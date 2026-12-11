import { createRemoteJWKSet, jwtVerify } from 'jose'
import { logger } from '@copiloto/backend-shared'
import { type AuthorizationParams, type ExchangeParams, GoogleAuthError, type GoogleIdentityProvider, type GoogleProfile } from './googleTypes'

const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com']

// Llaves públicas de Google para validar la firma del id_token (jose las cachea).
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null
const googleKeys = () => (jwks ??= createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs')))

/** OpenID Connect con Authorization Code + PKCE. El secreto nunca sale del backend. */
export class RealGoogleProvider implements GoogleIdentityProvider {
  readonly mode = 'real' as const

  constructor (private readonly clientId: string, private readonly clientSecret: string) {}

  authorizationUrl ({ state, nonce, codeChallenge, redirectUri }: AuthorizationParams): string {
    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account'
    })
    return `${AUTH_ENDPOINT}?${params.toString()}`
  }

  async exchangeCode ({ code, codeVerifier, nonce, redirectUri }: ExchangeParams): Promise<GoogleProfile> {
    const response = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: this.clientId,
        client_secret: this.clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: codeVerifier
      }),
      signal: AbortSignal.timeout(8000)
    })
    const data = await response.json().catch(() => null) as { id_token?: string, error?: string } | null
    if (!response.ok || typeof data?.id_token !== 'string') {
      logger.error('Google rechazó el intercambio del código', { status: response.status, error: data?.error })
      throw new GoogleAuthError('google_error')
    }

    const { payload } = await jwtVerify(data.id_token, googleKeys(), { issuer: ISSUERS, audience: this.clientId })
    if (payload.nonce !== nonce) throw new GoogleAuthError('google_estado_invalido')
    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') throw new GoogleAuthError('google_error')

    return {
      sub: payload.sub,
      email: payload.email,
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === 'string' ? payload.name : ''
    }
  }
}
