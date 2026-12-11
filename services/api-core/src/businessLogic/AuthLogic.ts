import { randomUUID } from 'node:crypto'
import {
  AppError, type Executor, type SessionTokens, audit, conflict, env, generateToken, hashPassword, hashToken,
  notFound, sendMailSafe, signAccessToken, tooManyRequests, unauthorized, verifyPassword, withTransaction
} from '@copiloto/backend-shared'
import { SubscriptionLogic } from '@copiloto/domain'
import { AuthAttemptDL } from '../dataLayer/AuthAttemptDL'
import { EmailTokenDL } from '../dataLayer/EmailTokenDL'
import { RefreshTokenDL } from '../dataLayer/RefreshTokenDL'
import { UserDL, type UserRow } from '../dataLayer/UserDL'
import type { LoginInput, PublicUser, RegisterInput, RequestContext } from '../interfaces/auth'
import { resetPasswordMessage, verifyEmailMessage } from './emailTemplates'

const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000
const RESET_TTL_MS = 60 * 60 * 1000
/** Dos pestañas pueden refrescar a la vez: un token recién rotado no se trata como robo. */
const REUSE_GRACE_MS = 30 * 1000

export const LOGIN_LOCK = { maxFailuresByEmail: 5, maxFailuresByIp: 30, windowMinutes: 15 }

const INVALID_CREDENTIALS = 'Correo o contraseña incorrectos.'
const SESSION_EXPIRED = 'Tu sesión expiró. Ingresa nuevamente.'

export interface AuthResult {
  user: PublicUser
  session: SessionTokens
}

export function toPublicUser (user: UserRow): PublicUser {
  return {
    publicId: user.public_id,
    email: user.email,
    name: user.name,
    role: user.role,
    emailVerified: user.email_verified_at !== null,
    createdAt: new Date(user.created_at).toISOString()
  }
}

export async function issueSession (user: UserRow, ctx: RequestContext, familyId: string, conn?: Executor): Promise<SessionTokens & { refreshTokenId: number }> {
  const refreshToken = generateToken()
  const refreshExpiresAt = new Date(Date.now() + REFRESH_TTL_MS)
  const refreshTokenId = await RefreshTokenDL.create({
    userId: user.id, familyId, tokenHash: hashToken(refreshToken), expiresAt: refreshExpiresAt, ip: ctx.ip, userAgent: ctx.userAgent
  }, conn)
  const accessToken = await signAccessToken({ id: user.id, publicId: user.public_id, role: user.role })
  return { accessToken, refreshToken, refreshExpiresAt, refreshTokenId }
}

async function sendVerification (user: UserRow): Promise<void> {
  const token = generateToken()
  await EmailTokenDL.invalidateOpen(user.id, 'verificar_correo')
  await EmailTokenDL.create({ userId: user.id, type: 'verificar_correo', tokenHash: hashToken(token), expiresAt: new Date(Date.now() + VERIFY_TTL_MS) })
  await sendMailSafe(verifyEmailMessage(user.email, user.name, `${env.appUrl}/verificar-correo?token=${token}`))
}

// Hash de referencia para igualar tiempos cuando el correo no existe (evita enumerar usuarios por timing).
let dummyHash: Promise<string> | null = null
const getDummyHash = async (): Promise<string> => await (dummyHash ??= hashPassword('contraseña-de-relleno-para-timing'))

export const AuthLogic = {
  async register (input: RegisterInput, ctx: RequestContext): Promise<AuthResult> {
    if (await UserDL.findByEmail(input.email) !== null) {
      throw conflict('Ya existe una cuenta con este correo. Intenta ingresar o recupera tu contraseña.')
    }
    const passwordHash = await hashPassword(input.password)
    let userId: number
    try {
      userId = await UserDL.create({ publicId: randomUUID(), email: input.email, passwordHash, name: input.name })
    } catch (err) {
      if ((err as { code?: string }).code === 'ER_DUP_ENTRY') throw conflict('Ya existe una cuenta con este correo.')
      throw err
    }
    const user = await UserDL.findById(userId)
    if (user === null) throw new Error('Usuario recién creado no encontrado')

    const session = await issueSession(user, ctx, randomUUID())
    await SubscriptionLogic.startTrial(user.id)
    await sendVerification(user)
    await audit({ userId: user.id, actor: 'usuario', action: 'auth.registro', entity: 'user', entityId: user.public_id, ip: ctx.ip })
    return { user: toPublicUser(user), session }
  },

  async login (input: LoginInput, ctx: RequestContext): Promise<AuthResult> {
    const [byEmail, byIp] = await Promise.all([
      AuthAttemptDL.recentFailuresByEmail(input.email, LOGIN_LOCK.windowMinutes),
      AuthAttemptDL.recentFailuresByIp(ctx.ip, LOGIN_LOCK.windowMinutes)
    ])
    if (byEmail >= LOGIN_LOCK.maxFailuresByEmail || byIp >= LOGIN_LOCK.maxFailuresByIp) {
      throw tooManyRequests(`Demasiados intentos fallidos. Espera ${LOGIN_LOCK.windowMinutes} minutos o recupera tu contraseña.`)
    }

    const user = await UserDL.findByEmail(input.email)
    // Cuentas sin contraseña (creadas con Google) responden igual que una clave incorrecta.
    const valid = user?.password_hash !== null && user?.password_hash !== undefined
      ? await verifyPassword(input.password, user.password_hash)
      : (await verifyPassword(input.password, await getDummyHash()), false)

    await AuthAttemptDL.record(input.email, ctx.ip, valid)
    if (user === null || !valid) {
      await audit({ userId: user?.id ?? null, actor: 'usuario', action: 'auth.ingreso_fallido', meta: { email: input.email }, ip: ctx.ip })
      throw new AppError(401, 'credenciales_invalidas', INVALID_CREDENTIALS)
    }

    const session = await issueSession(user, ctx, randomUUID())
    await UserDL.touchLastLogin(user.id)
    await audit({ userId: user.id, actor: 'usuario', action: 'auth.ingreso', ip: ctx.ip })
    return { user: toPublicUser(user), session }
  },

  /** Rota el refresh token. Si llega uno ya rotado (fuera de la gracia), se revoca toda la sesión. */
  async refresh (refreshToken: string | undefined, ctx: RequestContext): Promise<AuthResult> {
    if (refreshToken === undefined || refreshToken === '') throw unauthorized(SESSION_EXPIRED)

    const outcome = await withTransaction(async (conn) => {
      const row = await RefreshTokenDL.findByHashForUpdate(hashToken(refreshToken), conn)
      if (row === null) return { kind: 'invalid' as const }
      if (row.revoked_at !== null) {
        const recentlyRotated = row.replaced_by_id !== null && Date.now() - new Date(row.revoked_at).getTime() < REUSE_GRACE_MS
        if (recentlyRotated) return { kind: 'invalid' as const }
        await RefreshTokenDL.revokeFamily(row.family_id, conn)
        return { kind: 'reused' as const, userId: row.user_id }
      }
      if (new Date(row.expires_at).getTime() <= Date.now()) return { kind: 'invalid' as const }

      const user = await UserDL.findById(row.user_id, conn)
      if (user === null) return { kind: 'invalid' as const }
      const session = await issueSession(user, ctx, row.family_id, conn)
      await RefreshTokenDL.revoke(row.id, session.refreshTokenId, conn)
      return { kind: 'ok' as const, user, session }
    })

    if (outcome.kind === 'reused') {
      await audit({ userId: outcome.userId, actor: 'sistema', action: 'auth.refresh_reutilizado', ip: ctx.ip })
      throw unauthorized(SESSION_EXPIRED)
    }
    if (outcome.kind === 'invalid') throw unauthorized(SESSION_EXPIRED)
    return { user: toPublicUser(outcome.user), session: outcome.session }
  },

  async logout (refreshToken: string | undefined): Promise<void> {
    if (refreshToken !== undefined && refreshToken !== '') await RefreshTokenDL.revokeByHash(hashToken(refreshToken))
  },

  /** Siempre responde igual exista o no la cuenta. */
  async requestPasswordReset (email: string, ctx: RequestContext): Promise<void> {
    const user = await UserDL.findByEmail(email)
    if (user === null) return
    if (await EmailTokenDL.countRecent(user.id, 'restablecer_clave', 60) >= 3) return

    const token = generateToken()
    await EmailTokenDL.invalidateOpen(user.id, 'restablecer_clave')
    await EmailTokenDL.create({ userId: user.id, type: 'restablecer_clave', tokenHash: hashToken(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) })
    await sendMailSafe(resetPasswordMessage(user.email, user.name, `${env.appUrl}/restablecer?token=${token}`))
    await audit({ userId: user.id, actor: 'usuario', action: 'auth.solicitud_restablecer', ip: ctx.ip })
  },

  /** Cambia la contraseña y cierra todas las sesiones abiertas. */
  async resetPassword (token: string, password: string, ctx: RequestContext): Promise<void> {
    const passwordHash = await hashPassword(password)
    const userId = await withTransaction(async (conn) => {
      const row = await EmailTokenDL.findValidForUpdate(hashToken(token), 'restablecer_clave', conn)
      if (row === null) return null
      await EmailTokenDL.markUsed(row.id, conn)
      await UserDL.updatePassword(row.user_id, passwordHash, conn)
      await RefreshTokenDL.revokeAllForUser(row.user_id, conn)
      // Si pudo abrir el enlace, el correo es suyo.
      await UserDL.markEmailVerified(row.user_id, conn)
      return row.user_id
    })
    if (userId === null) throw new AppError(400, 'enlace_invalido', 'El enlace no es válido o ya expiró. Solicita uno nuevo.')
    await audit({ userId, actor: 'usuario', action: 'auth.clave_restablecida', ip: ctx.ip })
  },

  async verifyEmail (token: string, ctx: RequestContext): Promise<void> {
    const userId = await withTransaction(async (conn) => {
      const row = await EmailTokenDL.findValidForUpdate(hashToken(token), 'verificar_correo', conn)
      if (row === null) return null
      await EmailTokenDL.markUsed(row.id, conn)
      await UserDL.markEmailVerified(row.user_id, conn)
      return row.user_id
    })
    if (userId === null) throw new AppError(400, 'enlace_invalido', 'El enlace no es válido o ya expiró. Pide uno nuevo desde tu cuenta.')
    await audit({ userId, actor: 'usuario', action: 'auth.correo_verificado', ip: ctx.ip })
  },

  async resendVerification (userId: number): Promise<{ alreadyVerified: boolean }> {
    const user = await UserDL.findById(userId)
    if (user === null) throw notFound()
    if (user.email_verified_at !== null) return { alreadyVerified: true }
    if (await EmailTokenDL.countRecent(user.id, 'verificar_correo', 60) >= 5) {
      throw tooManyRequests('Ya enviamos varios correos. Revisa tu bandeja (y spam) o intenta en una hora.')
    }
    await sendVerification(user)
    return { alreadyVerified: false }
  },

  async getMe (userId: number): Promise<PublicUser> {
    const user = await UserDL.findById(userId)
    if (user === null) throw unauthorized()
    return toPublicUser(user)
  }
}
