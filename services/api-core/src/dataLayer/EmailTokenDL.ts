import { type Executor, execute, getPool, queryOne } from '@copiloto/backend-shared'

export type EmailTokenType = 'verificar_correo' | 'restablecer_clave'

export interface EmailTokenRow {
  id: number
  user_id: number
  type: EmailTokenType
}

export const EmailTokenDL = {
  async create (token: { userId: number, type: EmailTokenType, tokenHash: string, expiresAt: Date }, conn: Executor = getPool()): Promise<void> {
    await execute(
      'INSERT INTO email_tokens (user_id, type, token_hash, expires_at) VALUES (?, ?, ?, ?)',
      [token.userId, token.type, token.tokenHash, token.expiresAt],
      conn
    )
  },

  /** Solo tokens no usados y vigentes. FOR UPDATE: un enlace se puede usar una sola vez. */
  async findValidForUpdate (tokenHash: string, type: EmailTokenType, conn: Executor): Promise<EmailTokenRow | null> {
    return await queryOne<EmailTokenRow>(
      'SELECT id, user_id, type FROM email_tokens WHERE token_hash = ? AND type = ? AND used_at IS NULL AND expires_at > NOW(3) FOR UPDATE',
      [tokenHash, type],
      conn
    )
  },

  async markUsed (id: number, conn: Executor): Promise<void> {
    await execute('UPDATE email_tokens SET used_at = NOW(3) WHERE id = ?', [id], conn)
  },

  /** Al emitir un enlace nuevo, los anteriores del mismo tipo dejan de servir. */
  async invalidateOpen (userId: number, type: EmailTokenType, conn: Executor = getPool()): Promise<void> {
    await execute('UPDATE email_tokens SET used_at = NOW(3) WHERE user_id = ? AND type = ? AND used_at IS NULL', [userId, type], conn)
  },

  async countRecent (userId: number, type: EmailTokenType, minutes: number): Promise<number> {
    const row = await queryOne<{ total: number }>(
      'SELECT COUNT(*) AS total FROM email_tokens WHERE user_id = ? AND type = ? AND created_at > NOW(3) - INTERVAL ? MINUTE',
      [userId, type, minutes]
    )
    return Number(row?.total ?? 0)
  }
}
