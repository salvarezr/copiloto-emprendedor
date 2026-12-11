import type { APIGatewayProxyEvent } from 'aws-lambda'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppError, closePool, execute, hashToken, queryOne } from '@copiloto/backend-shared'
import { runMigrations } from '../../../../db/scripts/lib'
import { handler as loginHandler } from '../lambda/http/auth/login'
import { handler as meHandler } from '../lambda/http/me'
import { AuthLogic, LOGIN_LOCK } from './AuthLogic'

const ctx = { ip: '10.0.0.1', userAgent: 'vitest' }

async function lastEmailToken (to: string, template: string): Promise<string> {
  const row = await queryOne<{ body_text: string }>(
    'SELECT body_text FROM outbox_emails WHERE to_email = ? AND template = ? ORDER BY id DESC LIMIT 1', [to, template]
  )
  const match = row?.body_text.match(/token=([A-Za-z0-9_-]+)/)
  if (match === null || match === undefined) throw new Error(`No hay correo ${template} para ${to}`)
  return match[1]
}

async function expectAppError (promise: Promise<unknown>, status: number, code?: string): Promise<void> {
  const err = await promise.then(() => null, (e: unknown) => e)
  expect(err).toBeInstanceOf(AppError)
  expect((err as AppError).status).toBe(status)
  if (code !== undefined) expect((err as AppError).code).toBe(code)
}

function event (overrides: Partial<APIGatewayProxyEvent>): APIGatewayProxyEvent {
  return {
    body: null, headers: {}, multiValueHeaders: {}, httpMethod: 'GET', isBase64Encoded: false, path: '/',
    pathParameters: null, queryStringParameters: null, multiValueQueryStringParameters: null, stageVariables: null,
    resource: '/', requestContext: { identity: { sourceIp: '10.0.0.9' } } as APIGatewayProxyEvent['requestContext'],
    ...overrides
  }
}

beforeAll(async () => {
  await runMigrations({ reset: true, log: () => {} })
})

afterAll(async () => {
  await closePool()
})

describe('registro', () => {
  it('crea la cuenta, abre sesión y envía correo de verificación', async () => {
    const { user, session } = await AuthLogic.register({ name: 'Rosa', email: 'rosa@test.cl', password: 'Tortas2026' }, ctx)
    expect(user).toMatchObject({ email: 'rosa@test.cl', name: 'Rosa', role: 'user', emailVerified: false })
    expect(user).not.toHaveProperty('id')
    expect(session.accessToken).toBeTruthy()
    expect(await lastEmailToken('rosa@test.cl', 'verificar_correo')).toBeTruthy()
  })

  it('no permite correos duplicados', async () => {
    await expectAppError(AuthLogic.register({ name: 'Otra', email: 'rosa@test.cl', password: 'Tortas2026' }, ctx), 409)
  })

  it('verifica el correo con el enlace y el enlace sirve una sola vez', async () => {
    const token = await lastEmailToken('rosa@test.cl', 'verificar_correo')
    await AuthLogic.verifyEmail(token, ctx)
    const { session } = await AuthLogic.login({ email: 'rosa@test.cl', password: 'Tortas2026' }, ctx)
    expect(session).toBeTruthy()
    await expectAppError(AuthLogic.verifyEmail(token, ctx), 400, 'enlace_invalido')
  })
})

describe('ingreso', () => {
  it('rechaza credenciales incorrectas con un mensaje genérico', async () => {
    await expectAppError(AuthLogic.login({ email: 'rosa@test.cl', password: 'mala1234' }, ctx), 401, 'credenciales_invalidas')
    await expectAppError(AuthLogic.login({ email: 'noexiste@test.cl', password: 'mala1234' }, ctx), 401, 'credenciales_invalidas')
  })

  it('bloquea tras varios intentos fallidos, incluso con la clave correcta', async () => {
    await AuthLogic.register({ name: 'Lucho', email: 'lucho@test.cl', password: 'Mermelada1' }, ctx)
    for (let i = 0; i < LOGIN_LOCK.maxFailuresByEmail; i++) {
      await expectAppError(AuthLogic.login({ email: 'lucho@test.cl', password: 'mala1234' }, { ...ctx, ip: '10.0.0.2' }), 401)
    }
    await expectAppError(AuthLogic.login({ email: 'lucho@test.cl', password: 'Mermelada1' }, { ...ctx, ip: '10.0.0.2' }), 429)
  })
})

describe('refresh', () => {
  it('rota el token y detecta la reutilización de un token viejo', async () => {
    const { session: s1 } = await AuthLogic.register({ name: 'Ana', email: 'ana@test.cl', password: 'Velas2026' }, ctx)
    const { session: s2 } = await AuthLogic.refresh(s1.refreshToken, ctx)
    expect(s2.refreshToken).not.toBe(s1.refreshToken)

    // Dentro de la gracia (otra pestaña): 401 pero la sesión sigue viva.
    await expectAppError(AuthLogic.refresh(s1.refreshToken, ctx), 401)
    const { session: s3 } = await AuthLogic.refresh(s2.refreshToken, ctx)

    // Fuera de la gracia: se considera robo y se revoca toda la familia.
    await execute('UPDATE refresh_tokens SET revoked_at = NOW(3) - INTERVAL 5 MINUTE WHERE token_hash = ?', [hashToken(s1.refreshToken)])
    await expectAppError(AuthLogic.refresh(s1.refreshToken, ctx), 401)
    await expectAppError(AuthLogic.refresh(s3.refreshToken, ctx), 401)
  })

  it('cerrar sesión invalida el refresh', async () => {
    const { session } = await AuthLogic.login({ email: 'ana@test.cl', password: 'Velas2026' }, ctx)
    await AuthLogic.logout(session.refreshToken)
    await expectAppError(AuthLogic.refresh(session.refreshToken, ctx), 401)
  })
})

describe('restablecer contraseña', () => {
  it('cambia la clave, cierra las sesiones y el enlace no se reutiliza', async () => {
    const { session } = await AuthLogic.login({ email: 'ana@test.cl', password: 'Velas2026' }, ctx)
    await AuthLogic.requestPasswordReset('ana@test.cl', ctx)
    const token = await lastEmailToken('ana@test.cl', 'restablecer_clave')

    await AuthLogic.resetPassword(token, 'NuevaClave99', ctx)
    await expectAppError(AuthLogic.login({ email: 'ana@test.cl', password: 'Velas2026' }, ctx), 401)
    await AuthLogic.login({ email: 'ana@test.cl', password: 'NuevaClave99' }, ctx)
    await expectAppError(AuthLogic.refresh(session.refreshToken, ctx), 401)
    await expectAppError(AuthLogic.resetPassword(token, 'OtraClave99', ctx), 400, 'enlace_invalido')
  })

  it('no revela si el correo existe', async () => {
    await expect(AuthLogic.requestPasswordReset('fantasma@test.cl', ctx)).resolves.toBeUndefined()
  })
})

describe('handlers HTTP', () => {
  it('login entrega cookies httpOnly y /me las acepta', async () => {
    const res = await loginHandler(event({ httpMethod: 'POST', body: JSON.stringify({ email: 'ROSA@test.cl ', password: 'Tortas2026' }) }))
    expect(res.statusCode).toBe(200)
    const cookies = (res.multiValueHeaders?.['Set-Cookie'] ?? []) as string[]
    expect(cookies.some(c => c.startsWith('ce_at=') && c.includes('HttpOnly'))).toBe(true)
    expect(cookies.some(c => c.startsWith('ce_rt=') && c.includes('Path=/api/core/auth'))).toBe(true)

    const access = cookies.find(c => c.startsWith('ce_at='))?.split(';')[0]
    const me = await meHandler(event({ headers: { Cookie: access ?? '' } }))
    expect(me.statusCode).toBe(200)
    expect(JSON.parse(me.body).user.email).toBe('rosa@test.cl')
  })

  it('/me sin sesión responde 401 y la validación responde por campo', async () => {
    expect((await meHandler(event({}))).statusCode).toBe(401)
    const res = await loginHandler(event({ httpMethod: 'POST', body: JSON.stringify({ email: 'no-es-correo' }) }))
    expect(res.statusCode).toBe(400)
    const body = JSON.parse(res.body)
    expect(body.error.code).toBe('validacion')
    expect(body.error.details.map((d: { campo: string }) => d.campo)).toEqual(expect.arrayContaining(['email', 'password']))
  })
})
