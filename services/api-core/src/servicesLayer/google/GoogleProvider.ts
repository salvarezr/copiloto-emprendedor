import { env } from '@copiloto/backend-shared'
import { GoogleAuthError, type GoogleIdentityProvider } from './googleTypes'
import { MockGoogleProvider } from './MockGoogleProvider'
import { RealGoogleProvider } from './RealGoogleProvider'

export function getGoogleProvider (): GoogleIdentityProvider {
  const config = env.google
  if (config.mode === 'off') throw new GoogleAuthError('google_deshabilitado')
  if (config.mode === 'mock') {
    // El simulador permite entrar con cualquier correo: jamás fuera de local.
    if (!env.isLocal) throw new Error('GOOGLE_AUTH_MODE=mock solo está permitido en STAGE local o test')
    return new MockGoogleProvider()
  }
  if (config.clientId === '' || config.clientSecret === '') {
    throw new Error('GOOGLE_AUTH_MODE=real requiere GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET')
  }
  return new RealGoogleProvider(config.clientId, config.clientSecret)
}
