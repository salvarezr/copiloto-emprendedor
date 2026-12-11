import { AppError } from '@copiloto/backend-shared'

export interface GoogleProfile {
  /** Identificador estable de la cuenta Google (claim `sub`). */
  sub: string
  email: string
  emailVerified: boolean
  name: string
}

export interface AuthorizationParams {
  state: string
  nonce: string
  codeChallenge: string
  redirectUri: string
}

export interface ExchangeParams {
  code: string
  codeVerifier: string
  nonce: string
  redirectUri: string
}

/** Contrato común: el simulador local y Google real son intercambiables por configuración. */
export interface GoogleIdentityProvider {
  readonly mode: 'mock' | 'real'
  authorizationUrl: (params: AuthorizationParams) => string
  exchangeCode: (params: ExchangeParams) => Promise<GoogleProfile>
}

export type GoogleErrorCode = 'google_deshabilitado' | 'google_cancelado' | 'google_estado_invalido' | 'google_no_verificado' | 'google_error'

/** Error del flujo Google: su `code` viaja a la pantalla de ingreso como ?error=… */
export class GoogleAuthError extends AppError {
  constructor (code: GoogleErrorCode, message = 'No pudimos ingresar con Google.') {
    super(400, code, message)
  }
}
