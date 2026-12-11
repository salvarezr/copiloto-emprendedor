import { AppError, execute, queryOne, tooManyRequests } from '@copiloto/backend-shared'
import type { EffectivePlan } from '@copiloto/domain'
import type { AIUsageInfo, Tier } from '../ai/types'

/** En modo mock el costo se estima "como si" se hubiera usado el modelo real de cada nivel. */
const SIMULATED_PRICE_MODEL: Record<Tier, string> = {
  economico: process.env.AI_SIMULATED_ECONOMICO ?? 'claude-haiku-5-5',
  avanzado: process.env.AI_SIMULATED_AVANZADO ?? 'claude-sonnet-5-5'
}

const DAILY_HARD_CAP = 200
const PER_MINUTE_CAP = 15

const monthStart = (): Date => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)) }

export interface UsageRecord {
  userId: number
  businessId: number | null
  conversationId: number | null
  operation: string
  tier: Tier
  provider: string
  model: string
  usage: AIUsageInfo
  credits: number
  simulated: boolean
}

export const AIUsageService = {
  async creditsUsedThisMonth (userId: number): Promise<number> {
    const row = await queryOne<{ total: number | null }>('SELECT SUM(credits) AS total FROM ai_usage WHERE user_id = ? AND created_at >= ?', [userId, monthStart()])
    return Number(row?.total ?? 0)
  },

  /** Cuota del plan + protección contra abuso (por minuto y por día). */
  async assertCanSpend (userId: number, plan: EffectivePlan, credits: number): Promise<void> {
    const limits = await queryOne<{ minute: number, day: number }>(
      `SELECT SUM(created_at >= NOW(3) - INTERVAL 1 MINUTE) AS minute, SUM(created_at >= NOW(3) - INTERVAL 1 DAY) AS day
         FROM ai_usage WHERE user_id = ? AND created_at >= NOW(3) - INTERVAL 1 DAY`,
      [userId]
    )
    if (Number(limits?.minute ?? 0) >= PER_MINUTE_CAP) throw tooManyRequests('Vas muy rápido 🙂 Espera un minuto y seguimos.')
    if (Number(limits?.day ?? 0) >= DAILY_HARD_CAP) throw tooManyRequests('Llegaste al máximo de consultas por hoy. Mañana seguimos.')
    const used = await AIUsageService.creditsUsedThisMonth(userId)
    if (used + credits > plan.limits.ai_credits_month) {
      throw new AppError(402, 'sin_creditos', `Usaste las ${plan.limits.ai_credits_month} consultas al copiloto de tu plan ${plan.name} este mes. Sube de plan para seguir conversando.`, { used, limit: plan.limits.ai_credits_month })
    }
  },

  async costMicros (provider: string, model: string, tier: Tier, usage: AIUsageInfo, simulated: boolean): Promise<number> {
    const priceModel = simulated ? SIMULATED_PRICE_MODEL[tier] : model
    const priceProvider = simulated ? 'anthropic' : provider
    const price = await queryOne<{ input_per_mtok: number, output_per_mtok: number, cache_read_per_mtok: number }>(
      'SELECT input_per_mtok, output_per_mtok, cache_read_per_mtok FROM ai_model_prices WHERE provider = ? AND model = ? AND active = 1',
      [priceProvider, priceModel]
    )
    if (price === null) return 0
    // USD por millón de tokens × tokens = micro-dólares.
    return Math.round(usage.inputTokens * Number(price.input_per_mtok) + usage.outputTokens * Number(price.output_per_mtok) + usage.cacheReadTokens * Number(price.cache_read_per_mtok))
  },

  async record (r: UsageRecord): Promise<void> {
    const cost = await AIUsageService.costMicros(r.provider, r.model, r.tier, r.usage, r.simulated)
    await execute(
      `INSERT INTO ai_usage (user_id, business_id, conversation_id, operation, tier, provider, model, input_tokens, output_tokens, cache_read_tokens, credits, cost_usd_micros, simulated)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [r.userId, r.businessId, r.conversationId, r.operation, r.tier, r.provider, r.model, r.usage.inputTokens, r.usage.outputTokens, r.usage.cacheReadTokens, r.credits, cost, r.simulated ? 1 : 0]
    )
  },

  async summary (userId: number, plan: EffectivePlan) {
    const used = await AIUsageService.creditsUsedThisMonth(userId)
    const research = await queryOne<{ total: number }>("SELECT COUNT(*) AS total FROM ai_usage WHERE user_id = ? AND operation = 'mercado' AND created_at >= ?", [userId, monthStart()])
    return {
      plan: { code: plan.code, name: plan.name, status: plan.status },
      credits: { used, limit: plan.limits.ai_credits_month },
      research: { used: Number(research?.total ?? 0), limit: plan.limits.research_month }
    }
  }
}
