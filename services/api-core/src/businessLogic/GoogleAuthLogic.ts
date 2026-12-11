import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import {
  type SessionTokens, audit, env, generateToken, serializeCookie, signShortLivedToken, verifyShortLivedToken, withTransaction
} from '@copiloto/backend-shared'
import { SubscriptionLogic } from '@copiloto/domain'
import { IdentityDL } from '../dataLayer/IdentityDL'
import { RefreshTokenDL } from '../dataLayer/RefreshTokenDL'
import { UserDL, type UserRow } from '../dataLayer/UserDL'
import type { PublicUser, RequestContext } from '../interfaces/auth'
import { getGoogleProvider } from '../servicesLayer/google/GoogleProvider'
import { GoogleAuthError, type GoogleProfile } from '../servicesLayer/google/googleTypes'
import { issueSession, toPublicUser } from './AuthLogic'

export const OAUTH_COOKIE = 'ce_oauth'
const OAUTH_AUDIENCE = 'copiloto-oauth-state'
const OAUTH_TTL_SECONDS = 10 * 60

interface OAuthState extends Record<string, unknown> {
  state: string
  nonce: string
  verifier: string
  next: string
}

export type GoogleOutcome = 'ingreso' | 'registro' | 'vinculada'

const oauthCookiePath = (): string => `${env.refreshCookiePath}/google`

/** Solo rutas internas de la app (evita redirecciones abiertas). */
export function safeNext (next: string | undefined): string {
  if (next === undefined || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/app'
  return next
}

function sameString (a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

export function clearOAuthCookie (): string {
  return serializeCookie(OAUTH_COOKIE, '', { maxAgeSeconds: 0, path: oauthCookiePath(), secure: !env.isLocal })
}

/**
 * Busca o crea el usuario para una cuenta Google.
 * - Identidad ya vinculada → ingresa.
 * - Correo ya registrado → vincula. Si ese correo nunca se verificó, se anula su contraseña:
 *   quien la puso no demostró ser dueño del correo (evita robo de cuenta por pre-registro).
 * - Correo nuevo → crea la cuenta sin contraseña y con el correo verificado.
 */
async function resolveUser (profile: GoogleProfile): Promise<{ user: UserRow, outcome: GoogleOutcome }> {
  const email = profile.email.trim().toLowerCase()
  const name = (profile.name.trim() !== '' ? profile.name.trim() : email.split('@')[0]).slice(0, 80)

  return await withTransaction(async (conn) => {
    const identity = await IdentityDL.find('google', profile.sub, conn)
    if (identity !== null) {
      const user = await UserDL.findById(identity.user_id, conn)
      if (user === null) throw new GoogleAuthError('google_error')
      await IdentityDL.touch(identity.id, email, conn)
      return { user, outcome: 'ingreso' as const }
    }

    const existing = await UserDL.findByEmail(email, conn, true)
    if (existing !== null) {
      if (existing.email_verified_at === null) {
        await UserDL.updatePassword(existing.id, null, conn)
        await RefreshTokenDL.revokeAllForUser(existing.id, conn)
      }
      await UserDL.markEmailVerified(existing.id, conn)
      await IdentityDL.create({ userId: existing.id, provider: 'google', subject: profile.sub, email }, conn)
      const user = await UserDL.findById(existing.id, conn)
      if (user === null) throw new GoogleAuthError('google_error')
      return { user, outcome: 'vinculada' as const }
    }

    const userId = await UserDL.create({ publicId: randomUUID(), email, passwordHash: null, name }, conn)
    await UserDL.markEmailVerified(userId, conn)
    await IdentityDL.create({ userId, provider: 'google', subject: profile.sub, email }, conn)
    const user = await UserDL.findById(userId, conn)
    if (user === null) throw new GoogleAuthError('google_error')
    return { user, outcome: 'registro' as const }
  })
}

export const GoogleAuthLogic = {
  /** Paso 1: arma la URL de Google y guarda state/nonce/PKCE en una cookie firmada de 10 minutos. */
  async start (next: string | undefined): Promise<{ url: string, cookie: string }> {
    const provider = getGoogleProvider()
    const saved: OAuthState = { state: generateToken(), nonce: generateToken(), verifier: generateToken(), next: safeNext(next) }
    const codeChallenge = createHash('sha256').update(saved.verifier).digest('base64url')
    const token = await signShortLivedToken(saved, OAUTH_AUDIENCE, OAUTH_TTL_SECONDS)
    return {
      url: provider.authorizationUrl({ state: saved.state, nonce: saved.nonce, codeChallenge, redirectUri: env.google.redirectUri }),
      cookie: serializeCookie(OAUTH_COOKIE, token, { maxAgeSeconds: OAUTH_TTL_SECONDS, path: oauthCookiePath(), secure: !env.isLocal })
    }
  },

  /** Paso 2: Google vuelve con un código; se valida el state, se canjea y se abre sesión. */
  async callback (
    query: { code?: string, state?: string, error?: string },
    oauthCookie: string | undefined,
    ctx: RequestContext
  ): Promise<{ user: PublicUser, session: SessionTokens, next: string, outcome: GoogleOutcome }> {
    if (query.error !== undefined) throw new GoogleAuthError('google_cancelado')
    if (oauthCookie === undefined || oauthCookie === '' || query.state === undefined || query.code === undefined) {
      throw new GoogleAuthError('google_estado_invalido')
    }
    const saved = await verifyShortLivedToken<OAuthState>(oauthCookie, OAUTH_AUDIENCE).catch(() => null)
    if (saved === null || !sameString(saved.state, query.state)) throw new GoogleAuthError('google_estado_invalido')

    const profile = await getGoogleProvider().exchangeCode({
      code: query.code, codeVerifier: saved.verifier, nonce: saved.nonce, redirectUri: env.google.redirectUri
    })
    if (!profile.emailVerified) throw new GoogleAuthError('google_no_verificado')

    const { user, outcome } = await resolveUser(profile)
    if (outcome === 'registro') await SubscriptionLogic.startTrial(user.id)
    const session = await issueSession(user, ctx, randomUUID())
    await UserDL.touchLastLogin(user.id)
    await audit({ userId: user.id, actor: 'usuario', action: `auth.google_${outcome}`, ip: ctx.ip })
    return { user: toPublicUser(user), session, next: safeNext(saved.next), outcome }
  }
}
