import type { APIGatewayProxyEvent } from 'aws-lambda'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { AppError, closePool, queryOne } from '@copiloto/backend-shared'
import { runMigrations } from '../../../../db/scripts/lib'
import { handler as callbackHandler } from '../lambda/http/auth/google/googleCallback'
import { authorize as mockAuthorize, consent as mockConsent } from '../lambda/http/auth/google/googleMock'
import { AuthLogic } from './AuthLogic'
import { GoogleAuthLogic, OAUTH_COOKIE } from './GoogleAuthLogic'

const ctx = { ip: '10.0.0.5', userAgent: 'vitest' }

function event (query: Record<string, string>, cookie = ''): APIGatewayProxyEvent {
  return {
    body: null, headers: cookie !== '' ? { Cookie: cookie } : {}, multiValueHeaders: {}, httpMethod: 'GET', isBase64Encoded: false,
    path: '/', pathParameters: null, queryStringParameters: query, multiValueQueryStringParameters: null, stageVariables: null,
    resource: '/', requestContext: { identity: { sourceIp: '10.0.0.5' } } as APIGatewayProxyEvent['requestContext']
  }
}

/** Recorre el flujo como el navegador: start → simulador → callback. Devuelve lo que el callback recibe. */
async function googleFlow (account: { email: string, name: string }, next = '/app') {
  const { url, cookie } = await GoogleAuthLogic.start(next)
  const oauthCookie = decodeURIComponent(cookie.split(';')[0].slice(OAUTH_COOKIE.length + 1))
  const flow = Object.fromEntries(new URL(url).searchParams)

  const res = await mockAuthorize(event({ ...flow, ...account }))
  expect(res.statusCode).toBe(302)
  const location = new URL(String(res.headers?.Location))
  return { oauthCookie, code: location.searchParams.get('code') ?? '', state: location.searchParams.get('state') ?? '' }
}

async function expectGoogleError (promise: Promise<unknown>, code: string): Promise<void> {
  const err = await promise.then(() => null, (e: unknown) => e)
  expect(err).toBeInstanceOf(AppError)
  expect((err as AppError).code).toBe(code)
}

beforeAll(async () => {
  process.env.GOOGLE_AUTH_MODE = 'mock'
  await runMigrations({ reset: true, log: () => {} })
})

afterEach(() => {
  process.env.STAGE = 'test'
  process.env.GOOGLE_AUTH_MODE = 'mock'
})

afterAll(async () => {
  await closePool()
})

describe('registro e ingreso con Google', () => {
  it('crea la cuenta con el correo verificado y sin contraseña', async () => {
    const f = await googleFlow({ email: 'Rosa.Pasteleria@example.com', name: 'Rosa Pastelería' })
    const result = await GoogleAuthLogic.callback({ code: f.code, state: f.state }, f.oauthCookie, ctx)
    expect(result.outcome).toBe('registro')
    expect(result.user).toMatchObject({ email: 'rosa.pasteleria@example.com', name: 'Rosa Pastelería', emailVerified: true })
    const row = await queryOne<{ password_hash: string | null }>('SELECT password_hash FROM users WHERE email = ?', ['rosa.pasteleria@example.com'])
    expect(row?.password_hash).toBeNull()
    // Sin contraseña no se puede ingresar con correo y clave.
    await expectGoogleError(AuthLogic.login({ email: 'rosa.pasteleria@example.com', password: 'cualquiera1' }, ctx), 'credenciales_invalidas')
  })

  it('la segunda vez ingresa a la misma cuenta', async () => {
    const first = await googleFlow({ email: 'luis@example.com', name: 'Luis' })
    const a = await GoogleAuthLogic.callback({ code: first.code, state: first.state }, first.oauthCookie, ctx)
    const second = await googleFlow({ email: 'luis@example.com', name: 'Luis' })
    const b = await GoogleAuthLogic.callback({ code: second.code, state: second.state }, second.oauthCookie, ctx)
    expect(b.outcome).toBe('ingreso')
    expect(b.user.publicId).toBe(a.user.publicId)
  })

  it('vincula una cuenta existente con correo verificado y mantiene su contraseña', async () => {
    await AuthLogic.register({ name: 'Marta', email: 'marta@example.com', password: 'Marta2026' }, ctx)
    await queryOne('UPDATE users SET email_verified_at = NOW(3) WHERE email = ?', ['marta@example.com'])
    const f = await googleFlow({ email: 'marta@example.com', name: 'Marta G' })
    const result = await GoogleAuthLogic.callback({ code: f.code, state: f.state }, f.oauthCookie, ctx)
    expect(result.outcome).toBe('vinculada')
    expect(result.user.name).toBe('Marta')
    await AuthLogic.login({ email: 'marta@example.com', password: 'Marta2026' }, ctx)
  })

  it('si el correo nunca se verificó, anula la contraseña y las sesiones de quien lo registró', async () => {
    const { session } = await AuthLogic.register({ name: 'Intruso', email: 'victima@example.com', password: 'Intruso2026' }, ctx)
    const f = await googleFlow({ email: 'victima@example.com', name: 'Dueña real' })
    const result = await GoogleAuthLogic.callback({ code: f.code, state: f.state }, f.oauthCookie, ctx)
    expect(result.outcome).toBe('vinculada')
    expect(result.user.emailVerified).toBe(true)
    await expectGoogleError(AuthLogic.login({ email: 'victima@example.com', password: 'Intruso2026' }, ctx), 'credenciales_invalidas')
    await expectGoogleError(AuthLogic.refresh(session.refreshToken, ctx), 'no_autenticado')
  })
})

describe('protecciones del flujo', () => {
  it('rechaza un state que no coincide con la cookie', async () => {
    const a = await googleFlow({ email: 'x1@example.com', name: 'X' })
    const b = await googleFlow({ email: 'x1@example.com', name: 'X' })
    await expectGoogleError(GoogleAuthLogic.callback({ code: a.code, state: a.state }, b.oauthCookie, ctx), 'google_estado_invalido')
  })

  it('rechaza el callback sin cookie de estado', async () => {
    const a = await googleFlow({ email: 'x2@example.com', name: 'X' })
    await expectGoogleError(GoogleAuthLogic.callback({ code: a.code, state: a.state }, undefined, ctx), 'google_estado_invalido')
  })

  it('rechaza un código emitido para otro flujo (PKCE/nonce)', async () => {
    const a = await googleFlow({ email: 'x3@example.com', name: 'X' })
    const b = await googleFlow({ email: 'x3@example.com', name: 'X' })
    // Cookie y state del flujo B, pero el código del flujo A.
    await expectGoogleError(GoogleAuthLogic.callback({ code: a.code, state: b.state }, b.oauthCookie, ctx), 'google_estado_invalido')
  })

  it('informa cuando la persona cancela en Google', async () => {
    await expectGoogleError(GoogleAuthLogic.callback({ error: 'access_denied' }, 'x', ctx), 'google_cancelado')
  })

  it('no permite el simulador fuera de local', async () => {
    process.env.STAGE = 'dev'
    await expect(GoogleAuthLogic.start('/app')).rejects.toThrow(/solo está permitido/)
  })

  it('el simulador no devuelve el código a una URL ajena', async () => {
    const { url } = await GoogleAuthLogic.start('/app')
    const flow = Object.fromEntries(new URL(url).searchParams)
    const res = await mockConsent(event({ ...flow, redirect_uri: 'https://atacante.example/callback' }))
    expect(res.statusCode).toBe(400)
    const ok = await mockConsent(event(flow))
    expect(ok.statusCode).toBe(200)
    expect(ok.headers?.['Content-Type']).toContain('text/html')
  })

  it('normaliza el "next" para no redirigir fuera de la app', async () => {
    const f = await googleFlow({ email: 'x4@example.com', name: 'X' }, '//sitio-malo.example')
    const result = await GoogleAuthLogic.callback({ code: f.code, state: f.state }, f.oauthCookie, ctx)
    expect(result.next).toBe('/app')
  })
})

describe('handler del callback', () => {
  it('abre sesión con cookies y redirige a la app (con bienvenida si es nueva)', async () => {
    const f = await googleFlow({ email: 'nueva@example.com', name: 'Nueva' }, '/app/productos')
    const res = await callbackHandler(event({ code: f.code, state: f.state }, `${OAUTH_COOKIE}=${encodeURIComponent(f.oauthCookie)}`))
    expect(res.statusCode).toBe(302)
    expect(res.headers?.Location).toBe('http://localhost:5173/app/productos?bienvenida=1')
    const cookies = (res.multiValueHeaders?.['Set-Cookie'] ?? []) as string[]
    expect(cookies.some(c => c.startsWith('ce_at='))).toBe(true)
    expect(cookies.some(c => c.startsWith(`${OAUTH_COOKIE}=;`))).toBe(true)
  })

  it('ante un error vuelve a /ingresar con el código', async () => {
    const res = await callbackHandler(event({ error: 'access_denied' }))
    expect(res.headers?.Location).toBe('http://localhost:5173/ingresar?error=google_cancelado')
  })
})
