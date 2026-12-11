import { type Executor, execute, getPool, queryOne } from '@copiloto/backend-shared'

export interface UserRow {
  id: number
  public_id: string
  email: string
  /** null = cuenta creada con Google, sin contraseña propia. */
  password_hash: string | null
  name: string
  role: 'user' | 'admin'
  email_verified_at: Date | null
  last_login_at: Date | null
  created_at: Date
}

const COLUMNS = 'id, public_id, email, password_hash, name, role, email_verified_at, last_login_at, created_at'

export const UserDL = {
  async findByEmail (email: string, conn: Executor = getPool(), forUpdate = false): Promise<UserRow | null> {
    return await queryOne<UserRow>(
      `SELECT ${COLUMNS} FROM users WHERE email = ? AND deleted_at IS NULL${forUpdate ? ' FOR UPDATE' : ''}`, [email], conn
    )
  },

  async findById (id: number, conn: Executor = getPool()): Promise<UserRow | null> {
    return await queryOne<UserRow>(`SELECT ${COLUMNS} FROM users WHERE id = ? AND deleted_at IS NULL`, [id], conn)
  },

  async create (user: { publicId: string, email: string, passwordHash: string | null, name: string }, conn: Executor = getPool()): Promise<number> {
    const result = await execute(
      'INSERT INTO users (public_id, email, password_hash, name) VALUES (?, ?, ?, ?)',
      [user.publicId, user.email, user.passwordHash, user.name],
      conn
    )
    return result.insertId
  },

  async touchLastLogin (id: number): Promise<void> {
    await execute('UPDATE users SET last_login_at = NOW(3) WHERE id = ?', [id])
  },

  async updatePassword (id: number, passwordHash: string | null, conn: Executor = getPool()): Promise<void> {
    await execute('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, id], conn)
  },

  async markEmailVerified (id: number, conn: Executor = getPool()): Promise<void> {
    await execute('UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW(3)) WHERE id = ?', [id], conn)
  }
}
