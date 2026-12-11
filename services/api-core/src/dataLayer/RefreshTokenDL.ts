import { type Executor, execute, getPool, queryOne } from '@copiloto/backend-shared'

export interface RefreshTokenRow {
  id: number
  user_id: number
  family_id: string
  token_hash: string
  expires_at: Date
  revoked_at: Date | null
  replaced_by_id: number | null
}

export const RefreshTokenDL = {
  async create (
    token: { userId: number, familyId: string, tokenHash: string, expiresAt: Date, ip: string, userAgent: string },
    conn: Executor = getPool()
  ): Promise<number> {
    const result = await execute(
      'INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?)',
      [token.userId, token.familyId, token.tokenHash, token.expiresAt, token.ip, token.userAgent],
      conn
    )
    return result.insertId
  },

  /** Bloquea la fila para que dos refresh simultáneos no roten el mismo token. */
  async findByHashForUpdate (tokenHash: string, conn: Executor): Promise<RefreshTokenRow | null> {
    return await queryOne<RefreshTokenRow>(
      'SELECT id, user_id, family_id, token_hash, expires_at, revoked_at, replaced_by_id FROM refresh_tokens WHERE token_hash = ? FOR UPDATE',
      [tokenHash],
      conn
    )
  },

  async revoke (id: number, replacedById: number | null, conn: Executor = getPool()): Promise<void> {
    await execute(
      'UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW(3)), replaced_by_id = COALESCE(replaced_by_id, ?) WHERE id = ?',
      [replacedById, id],
      conn
    )
  },

  async revokeByHash (tokenHash: string): Promise<void> {
    await execute('UPDATE refresh_tokens SET revoked_at = NOW(3) WHERE token_hash = ? AND revoked_at IS NULL', [tokenHash])
  },

  async revokeFamily (familyId: string, conn: Executor = getPool()): Promise<void> {
    await execute('UPDATE refresh_tokens SET revoked_at = NOW(3) WHERE family_id = ? AND revoked_at IS NULL', [familyId], conn)
  },

  async revokeAllForUser (userId: number, conn: Executor = getPool()): Promise<void> {
    await execute('UPDATE refresh_tokens SET revoked_at = NOW(3) WHERE user_id = ? AND revoked_at IS NULL', [userId], conn)
  }
}
