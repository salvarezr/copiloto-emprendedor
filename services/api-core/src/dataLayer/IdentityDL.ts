import { type Executor, execute, getPool, queryOne } from '@copiloto/backend-shared'

export type IdentityProvider = 'google'

export interface IdentityRow {
  id: number
  user_id: number
  provider: IdentityProvider
  provider_subject: string
  email: string
}

export const IdentityDL = {
  async find (provider: IdentityProvider, subject: string, conn: Executor = getPool()): Promise<IdentityRow | null> {
    return await queryOne<IdentityRow>(
      'SELECT id, user_id, provider, provider_subject, email FROM user_identities WHERE provider = ? AND provider_subject = ?',
      [provider, subject],
      conn
    )
  },

  async create (identity: { userId: number, provider: IdentityProvider, subject: string, email: string }, conn: Executor = getPool()): Promise<void> {
    await execute(
      'INSERT INTO user_identities (user_id, provider, provider_subject, email, last_used_at) VALUES (?, ?, ?, ?, NOW(3))',
      [identity.userId, identity.provider, identity.subject, identity.email],
      conn
    )
  },

  async touch (id: number, email: string, conn: Executor = getPool()): Promise<void> {
    await execute('UPDATE user_identities SET last_used_at = NOW(3), email = ? WHERE id = ?', [email, id], conn)
  }
}
