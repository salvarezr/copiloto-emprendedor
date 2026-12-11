import { createHash } from 'node:crypto'
import { env, signShortLivedToken, verifyShortLivedToken } from '@copiloto/backend-shared'
import { type AuthorizationParams, type ExchangeParams, GoogleAuthError, type GoogleIdentityProvider, type GoogleProfile } from './googleTypes'

const MOCK_CODE_AUDIENCE = 'copiloto-google-mock-code'

interface MockCodePayload extends Record<string, unknown> {
  sub: string
  email: string
  name: string
  nonce: string
  challenge: string
}

/** `sub` estable por correo, como en Google: la misma cuenta siempre tiene el mismo id. */
export function mockSubject (email: string): string {
  return `mock-${createHash('sha256').update(email.toLowerCase()).digest('hex').slice(0, 20)}`
}

/** Emite el "código de autorización" del simulador (lo usa la página de consentimiento local). */
export async function issueMockCode (profile: { email: string, name: string }, nonce: string, challenge: string): Promise<string> {
  const email = profile.email.trim().toLowerCase()
  return await signShortLivedToken({ sub: mockSubject(email), email, name: profile.name, nonce, challenge }, MOCK_CODE_AUDIENCE, 120)
}

/**
 * Simulador local de Google: misma forma de flujo (redirect → consentimiento → código → callback),
 * incluido PKCE y nonce, pero sin salir del computador.
 */
export class MockGoogleProvider implements GoogleIdentityProvider {
  readonly mode = 'mock' as const

  authorizationUrl ({ state, nonce, codeChallenge, redirectUri }: AuthorizationParams): string {
    const params = new URLSearchParams({ state, nonce, code_challenge: codeChallenge, redirect_uri: redirectUri })
    return `${env.appUrl}/api/core/auth/google/mock-consent?${params.toString()}`
  }

  async exchangeCode ({ code, codeVerifier, nonce }: ExchangeParams): Promise<GoogleProfile> {
    const payload = await verifyShortLivedToken<MockCodePayload>(code, MOCK_CODE_AUDIENCE).catch(() => null)
    if (payload === null) throw new GoogleAuthError('google_error')
    const challenge = createHash('sha256').update(codeVerifier).digest('base64url')
    if (payload.nonce !== nonce || payload.challenge !== challenge) throw new GoogleAuthError('google_estado_invalido')
    return { sub: payload.sub, email: payload.email, emailVerified: true, name: payload.name }
  }
}
