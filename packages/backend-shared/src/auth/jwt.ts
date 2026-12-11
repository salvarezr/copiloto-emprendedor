import { SignJWT, jwtVerify } from 'jose'
import { env } from '../config/env'

export type Role = 'user' | 'admin'

export interface AuthUser {
  /** id interno (BIGINT). Nunca se expone en URLs ni respuestas. */
  id: number
  publicId: string
  role: Role
}

const ISSUER = 'copiloto'
const AUDIENCE = 'copiloto-web'
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60

const key = (): Uint8Array => new TextEncoder().encode(env.jwtSecret)

export async function signAccessToken (user: AuthUser): Promise<string> {
  return await new SignJWT({ uid: user.id, role: user.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.publicId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(key())
}

/**
 * Token firmado de vida corta para datos temporales (estado OAuth, código del simulador).
 * El `audience` separa usos: un token de un tipo no sirve para otro.
 */
export async function signShortLivedToken (payload: Record<string, unknown>, audience: string, ttlSeconds: number): Promise<string> {
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(key())
}

export async function verifyShortLivedToken<T extends Record<string, unknown>> (token: string, audience: string): Promise<T> {
  const { payload } = await jwtVerify(token, key(), { issuer: ISSUER, audience, algorithms: ['HS256'] })
  return payload as T
}

export async function verifyAccessToken (token: string): Promise<AuthUser> {
  const { payload } = await jwtVerify(token, key(), { issuer: ISSUER, audience: AUDIENCE, algorithms: ['HS256'] })
  const { uid, role, sub } = payload as { uid?: unknown, role?: unknown, sub?: unknown }
  if (typeof uid !== 'number' || typeof sub !== 'string' || (role !== 'user' && role !== 'admin')) {
    throw new Error('Token con formato inválido')
  }
  return { id: uid, publicId: sub, role }
}
