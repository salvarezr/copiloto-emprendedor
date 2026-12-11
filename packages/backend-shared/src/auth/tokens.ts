import { createHash, randomBytes } from 'node:crypto'

/** Token opaco para el usuario (refresh, verificación de correo, restablecer clave). */
export function generateToken (): string {
  return randomBytes(32).toString('base64url')
}

/** En la BD solo se guarda el hash: si la BD se filtra, los tokens no sirven. */
export function hashToken (token: string): string {
  return createHash('sha256').update(token).digest('hex')
}
