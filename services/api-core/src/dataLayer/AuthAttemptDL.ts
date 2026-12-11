import { execute, queryOne } from '@copiloto/backend-shared'

export const AuthAttemptDL = {
  async record (email: string, ip: string, success: boolean): Promise<void> {
    await execute('INSERT INTO auth_attempts (email, ip, success) VALUES (?, ?, ?)', [email, ip, success ? 1 : 0])
  },

  /** Fallos recientes del correo desde su último ingreso exitoso. */
  async recentFailuresByEmail (email: string, minutes: number): Promise<number> {
    const row = await queryOne<{ total: number }>(
      `SELECT COUNT(*) AS total FROM auth_attempts
        WHERE email = ? AND success = 0
          AND created_at > GREATEST(
            NOW(3) - INTERVAL ? MINUTE,
            COALESCE((SELECT MAX(created_at) FROM auth_attempts WHERE email = ? AND success = 1), '1970-01-01')
          )`,
      [email, minutes, email]
    )
    return Number(row?.total ?? 0)
  },

  async recentFailuresByIp (ip: string, minutes: number): Promise<number> {
    const row = await queryOne<{ total: number }>(
      'SELECT COUNT(*) AS total FROM auth_attempts WHERE ip = ? AND success = 0 AND created_at > NOW(3) - INTERVAL ? MINUTE',
      [ip, minutes]
    )
    return Number(row?.total ?? 0)
  }
}
