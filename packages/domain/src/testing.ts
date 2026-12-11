// Utilidades SOLO para tests de integración.
import { randomUUID } from 'node:crypto'
import { execute, hashPassword } from '@copiloto/backend-shared'

let counter = 0

/** Crea un usuario directo en la BD y devuelve su id interno. */
export async function createTestUser (prefix = 'user'): Promise<{ id: number, email: string }> {
  counter++
  const email = `${prefix}-${Date.now().toString(36)}-${counter}@test.cl`
  const result = await execute(
    'INSERT INTO users (public_id, email, password_hash, name, email_verified_at) VALUES (?, ?, ?, ?, NOW(3))',
    [randomUUID(), email, await hashPassword('Prueba2026'), 'Usuario Test']
  )
  return { id: result.insertId, email }
}
