import { randomUUID } from 'node:crypto'
import { type Executor, execute, getPool, queryOne } from '@copiloto/backend-shared'

export const TRIAL_DAYS = 14
export const TRIAL_PLAN = 'crece'

export interface SubscriptionRow {
  id: number
  public_id: string
  user_id: number
  plan_id: number
  plan_code: string
  plan_name: string
  plan_price: number
  status: 'trial' | 'activa' | 'impaga' | 'cancelada'
  provider: string
  current_period_start: Date
  current_period_end: Date
  cancel_at_period_end: number
  pending_plan_id: number | null
  pending_plan_code: string | null
  canceled_at: Date | null
}

export const SubscriptionLogic = {
  async latest (userId: number, conn: Executor = getPool(), forUpdate = false): Promise<SubscriptionRow | null> {
    return await queryOne<SubscriptionRow>(
      `SELECT s.*, p.code AS plan_code, p.name AS plan_name, p.price_clp AS plan_price, pp.code AS pending_plan_code
         FROM subscriptions s JOIN plans p ON p.id = s.plan_id LEFT JOIN plans pp ON pp.id = s.pending_plan_id
        WHERE s.user_id = ? ORDER BY s.id DESC LIMIT 1${forUpdate ? ' FOR UPDATE' : ''}`,
      [userId], conn
    )
  },

  /**
   * Prueba gratis de Crece al registrarse (sin tarjeta). Solo una vez por usuario:
   * si ya tuvo cualquier suscripción, no se repite.
   */
  async startTrial (userId: number): Promise<void> {
    const existing = await queryOne<{ id: number }>('SELECT id FROM subscriptions WHERE user_id = ? LIMIT 1', [userId])
    if (existing !== null) return
    const plan = await queryOne<{ id: number }>('SELECT id FROM plans WHERE code = ? AND active = 1', [TRIAL_PLAN])
    if (plan === null) return
    await execute(
      `INSERT INTO subscriptions (public_id, user_id, plan_id, status, provider, current_period_start, current_period_end)
       VALUES (?, ?, ?, 'trial', 'trial', NOW(3), NOW(3) + INTERVAL ? DAY)`,
      [randomUUID(), userId, plan.id, TRIAL_DAYS]
    )
  }
}
