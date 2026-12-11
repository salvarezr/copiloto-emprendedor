import { AppError, queryOne } from '@copiloto/backend-shared'

export interface PlanLimits {
  max_products: number
  ai_credits_month: number
  research_month: number
  max_businesses: number
}

export interface EffectivePlan {
  code: string
  name: string
  priceClp: number
  features: string[]
  limits: PlanLimits
  /** Estado de la suscripción que da acceso a este plan. */
  status: 'gratis' | 'trial' | 'activa' | 'impaga' | 'cancelada'
  periodEnd: string | null
}

interface PlanRow { code: string, name: string, price_clp: number, features: string[], limits: PlanLimits }

const FREE_FALLBACK: PlanRow = {
  code: 'gratis', name: 'Gratis', price_clp: 0,
  features: ['descubrimiento_basico', 'calculadora_basica', 'copiloto_limitado'],
  limits: { max_products: 3, ai_credits_month: 30, research_month: 0, max_businesses: 1 }
}

/** Días de gracia con el plan pagado después de un pago rechazado. */
export const GRACE_DAYS = 3

async function planByCode (code: string): Promise<PlanRow> {
  return await queryOne<PlanRow>('SELECT code, name, price_clp, features, limits FROM plans WHERE code = ?', [code]) ?? FREE_FALLBACK
}

const toEffective = (plan: PlanRow, status: EffectivePlan['status'], periodEnd: Date | null): EffectivePlan => ({
  code: plan.code, name: plan.name, priceClp: Number(plan.price_clp), features: plan.features, limits: plan.limits, status,
  periodEnd: periodEnd === null ? null : new Date(periodEnd).toISOString()
})

export const PlanLogic = {
  /**
   * Plan con el que el usuario opera hoy:
   * - trial o activa vigente → ese plan
   * - impaga dentro de la gracia → ese plan
   * - cualquier otro caso → Gratis (los datos no se borran)
   */
  async getEffectivePlan (userId: number): Promise<EffectivePlan> {
    const sub = await queryOne<{ status: EffectivePlan['status'], plan_code: string, current_period_end: Date }>(
      `SELECT s.status, p.code AS plan_code, s.current_period_end
         FROM subscriptions s JOIN plans p ON p.id = s.plan_id
        WHERE s.user_id = ? ORDER BY s.id DESC LIMIT 1`,
      [userId]
    )
    if (sub !== null) {
      const end = new Date(sub.current_period_end).getTime()
      const now = Date.now()
      const valid = (sub.status === 'trial' || sub.status === 'activa') && end > now
      const inGrace = sub.status === 'impaga' && end + GRACE_DAYS * 86_400_000 > now
      if (valid || inGrace) return toEffective(await planByCode(sub.plan_code), sub.status, sub.current_period_end)
    }
    return toEffective(await planByCode('gratis'), 'gratis', null)
  },

  async hasFeature (userId: number, feature: string): Promise<boolean> {
    return (await PlanLogic.getEffectivePlan(userId)).features.includes(feature)
  },

  /** Bloquea con un mensaje amable y el código que el front usa para ofrecer subir de plan. */
  async requireFeature (userId: number, feature: string, message: string): Promise<void> {
    if (!(await PlanLogic.hasFeature(userId, feature))) throw new AppError(402, 'requiere_plan', message, { feature })
  },

  async assertLimit (userId: number, limit: keyof PlanLimits, currentCount: number, message: (max: number, plan: string) => string): Promise<void> {
    const plan = await PlanLogic.getEffectivePlan(userId)
    const max = plan.limits[limit]
    if (currentCount >= max) throw new AppError(402, 'limite_plan', message(max, plan.name), { limit, max, plan: plan.code })
  }
}
