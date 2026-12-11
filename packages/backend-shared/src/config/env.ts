// Getters (no constantes) para que los tests puedan cambiar variables antes del primer uso.

function required (name: string): string {
  const value = process.env[name]
  if (value === undefined || value === '') throw new Error(`Falta la variable de entorno ${name}`)
  return value
}

export const env = {
  get stage (): string {
    return process.env.STAGE ?? 'local'
  },
  get isLocal (): boolean {
    return this.stage === 'local' || this.stage === 'test'
  },
  get appUrl (): string {
    return process.env.APP_URL ?? 'http://localhost:5173'
  },
  get db () {
    return {
      host: process.env.DB_HOST ?? '127.0.0.1',
      port: Number(process.env.DB_PORT ?? 3306),
      user: required('DB_USER'),
      password: process.env.DB_PASSWORD ?? '',
      database: required('DB_NAME')
    }
  },
  get jwtSecret (): string {
    const secret = required('JWT_SECRET')
    if (secret.length < 32) throw new Error('JWT_SECRET debe tener al menos 32 caracteres')
    return secret
  },
  get mailProvider (): string {
    return process.env.MAIL_PROVIDER ?? 'console'
  },
  get mailSilent (): boolean {
    return process.env.MAIL_SILENT === '1'
  },
  /**
   * Ingreso con Google.
   * - mock: simulador local (solo permitido en STAGE local/test).
   * - real: Google de verdad (requiere GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET).
   * - off: botón deshabilitado.
   */
  get google (): { mode: 'mock' | 'real' | 'off', clientId: string, clientSecret: string, redirectUri: string } {
    const raw = process.env.GOOGLE_AUTH_MODE ?? 'mock'
    const mode = raw === 'real' || raw === 'off' ? raw : 'mock'
    return {
      mode,
      clientId: process.env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      redirectUri: process.env.GOOGLE_REDIRECT_URI ?? `${this.appUrl}/api/core/auth/google/callback`
    }
  },
  /** Ruta del navegador donde viaja la cookie de refresh (en local pasa por el proxy de Vite). */
  get refreshCookiePath (): string {
    return process.env.REFRESH_COOKIE_PATH ?? '/api/core/auth'
  }
}
