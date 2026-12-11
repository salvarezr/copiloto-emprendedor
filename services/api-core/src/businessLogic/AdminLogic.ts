import { z } from 'zod'
import { audit, execute, notFound, query, queryOne } from '@copiloto/backend-shared'
import { VAT_RATE, iso } from '@copiloto/domain'

// Panel interno. Solo lectura de agregados + edición de planes y configuración (auditada).

export const DEFAULT_SETTINGS = {
  usd_clp: 950,
  payment_fee_pct: 3.5,
  ai_cost_alert_pct: 15
}
export type SettingKey = keyof typeof DEFAULT_SETTINGS

export const settingsSchema = z.object({
  usd_clp: z.coerce.number().min(100).max(5000),
  payment_fee_pct: z.coerce.number().min(0).max(20),
  ai_cost_alert_pct: z.coerce.number().min(1).max(100)
}).partial()

export const planUpdateSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(255),
  priceClp: z.coerce.number().int().min(0).max(1_000_000),
  bullets: z.array(z.string().trim().min(1).max(120)).max(10),
  features: z.array(z.string().trim().min(1).max(60)).max(30),
  limits: z.object({
    max_products: z.coerce.number().int().min(0).max(100_000),
    ai_credits_month: z.coerce.number().int().min(0).max(1_000_000),
    research_month: z.coerce.number().int().min(0).max(10_000),
    max_businesses: z.coerce.number().int().min(1).max(100)
  }),
  highlighted: z.boolean(),
  active: z.boolean()
})

/** Suscripción vigente (la última) de cada usuario. */
const LATEST_SUB = `
  SELECT s.* FROM subscriptions s
  JOIN (SELECT user_id, MAX(id) AS id FROM subscriptions GROUP BY user_id) last ON last.id = s.id`

export const AdminLogic = {
  async settings (): Promise<typeof DEFAULT_SETTINGS> {
    const rows = await query<{ setting_key: SettingKey, value: number }>('SELECT setting_key, value FROM app_settings')
    const result = { ...DEFAULT_SETTINGS }
    for (const row of rows) if (row.setting_key in result) result[row.setting_key] = Number(row.value)
    return result
  },

  async updateSettings (adminId: number, input: z.infer<typeof settingsSchema>) {
    for (const [key, value] of Object.entries(input)) {
      if (value === undefined) continue
      await execute('INSERT INTO app_settings (setting_key, value) VALUES (?, ?) AS n ON DUPLICATE KEY UPDATE value = n.value', [key, JSON.stringify(value)])
    }
    await audit({ userId: adminId, actor: 'admin', action: 'admin.configuracion', meta: input })
    return await AdminLogic.settings()
  },

  async metrics () {
    const settings = await AdminLogic.settings()
    const [users, subs, revenue, ai, aiDaily, aiByOperation] = await Promise.all([
      queryOne<{ total: number, active30: number, new30: number }>(
        `SELECT COUNT(*) AS total,
                SUM(last_login_at >= NOW(3) - INTERVAL 30 DAY OR id IN (SELECT DISTINCT user_id FROM ai_usage WHERE created_at >= NOW(3) - INTERVAL 30 DAY)) AS active30,
                SUM(created_at >= NOW(3) - INTERVAL 30 DAY) AS new30
           FROM users WHERE deleted_at IS NULL AND role = 'user'`
      ),
      query<{ status: string, code: string, name: string, price_clp: number, total: number, canceled30: number }>(
        `SELECT s.status, p.code, p.name, p.price_clp, COUNT(*) AS total,
                SUM(s.status = 'cancelada' AND s.provider <> 'trial' AND s.canceled_at >= NOW(3) - INTERVAL 30 DAY) AS canceled30
           FROM (${LATEST_SUB}) s JOIN plans p ON p.id = s.plan_id
          WHERE (s.status <> 'cancelada' OR s.canceled_at >= NOW(3) - INTERVAL 30 DAY)
          GROUP BY s.status, p.code, p.name, p.price_clp`
      ),
      queryOne<{ total: number | null, count: number }>("SELECT SUM(amount_clp) AS total, COUNT(*) AS count FROM payments WHERE status = 'aprobado' AND paid_at >= NOW(3) - INTERVAL 30 DAY"),
      queryOne<{ credits: number | null, cost: number | null, users: number, simulated: number | null }>(
        'SELECT SUM(credits) AS credits, SUM(cost_usd_micros) AS cost, COUNT(DISTINCT user_id) AS users, SUM(simulated) AS simulated FROM ai_usage WHERE created_at >= NOW(3) - INTERVAL 30 DAY'
      ),
      query<{ day: string, cost: number, calls: number }>(
        "SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day, SUM(cost_usd_micros) AS cost, COUNT(*) AS calls FROM ai_usage WHERE created_at >= NOW(3) - INTERVAL 14 DAY GROUP BY day ORDER BY day"
      ),
      query<{ operation: string, model: string, calls: number, input_tokens: number, output_tokens: number, cost: number }>(
        `SELECT operation, model, COUNT(*) AS calls, SUM(input_tokens) AS input_tokens, SUM(output_tokens) AS output_tokens, SUM(cost_usd_micros) AS cost
           FROM ai_usage WHERE created_at >= NOW(3) - INTERVAL 30 DAY GROUP BY operation, model ORDER BY cost DESC`
      )
    ])

    const paying = subs.filter(s => s.status === 'activa' || s.status === 'impaga')
    const mrrGross = paying.reduce((sum, s) => sum + Number(s.price_clp) * Number(s.total), 0)
    const mrrNet = mrrGross / (1 + VAT_RATE)
    const paymentFees = mrrGross * (settings.payment_fee_pct / 100)
    const aiCostUsd = Number(ai?.cost ?? 0) / 1_000_000
    const aiCostClp = aiCostUsd * settings.usd_clp
    const margin = mrrNet - paymentFees - aiCostClp
    const totalUsers = Number(users?.total ?? 0)
    const payingUsers = paying.reduce((sum, s) => sum + Number(s.total), 0)
    const canceled30 = subs.reduce((sum, s) => sum + Number(s.canceled30 ?? 0), 0)
    const activeAiUsers = Number(ai?.users ?? 0)

    return {
      users: { total: totalUsers, active30: Number(users?.active30 ?? 0), new30: Number(users?.new30 ?? 0) },
      subscriptions: {
        paying: payingUsers,
        trials: subs.filter(s => s.status === 'trial').reduce((sum, s) => sum + Number(s.total), 0),
        unpaid: subs.filter(s => s.status === 'impaga').reduce((sum, s) => sum + Number(s.total), 0),
        canceled30,
        byPlan: paying.map(s => ({ code: s.code, name: s.name, status: s.status, count: Number(s.total), priceClp: Number(s.price_clp) }))
      },
      revenue: {
        mrrGross: Math.round(mrrGross),
        mrrNet: Math.round(mrrNet),
        collected30: Number(revenue?.total ?? 0),
        payments30: Number(revenue?.count ?? 0)
      },
      conversionPct: totalUsers === 0 ? 0 : Math.round((payingUsers / totalUsers) * 1000) / 10,
      churnPct: payingUsers + canceled30 === 0 ? 0 : Math.round((canceled30 / (payingUsers + canceled30)) * 1000) / 10,
      ai: {
        credits30: Number(ai?.credits ?? 0),
        costUsd30: Math.round(aiCostUsd * 100) / 100,
        costClp30: Math.round(aiCostClp),
        avgCostClpPerActiveUser: activeAiUsers === 0 ? 0 : Math.round(aiCostClp / activeAiUsers),
        simulated: Number(ai?.simulated ?? 0) > 0,
        daily: aiDaily.map(d => ({ day: d.day, costUsd: Number(d.cost) / 1_000_000, calls: Number(d.calls) })),
        byOperation: aiByOperation.map(o => ({ operation: o.operation, model: o.model, calls: Number(o.calls), inputTokens: Number(o.input_tokens), outputTokens: Number(o.output_tokens), costUsd: Number(o.cost) / 1_000_000 }))
      },
      margin: {
        paymentFees: Math.round(paymentFees),
        aiCostClp: Math.round(aiCostClp),
        estimated: Math.round(margin),
        pct: mrrNet === 0 ? null : Math.round((margin / mrrNet) * 1000) / 10,
        aiShareOfRevenuePct: mrrNet === 0 ? null : Math.round((aiCostClp / mrrNet) * 1000) / 10,
        alertPct: settings.ai_cost_alert_pct
      },
      settings
    }
  },

  async users (search: string) {
    const like = `%${search.trim()}%`
    const rows = await query<{ public_id: string, email: string, name: string, role: string, email_verified_at: Date | null, created_at: Date, last_login_at: Date | null, business_name: string | null, plan_code: string | null, sub_status: string | null, credits: number | null, products: number }>(
      `SELECT u.public_id, u.email, u.name, u.role, u.email_verified_at, u.created_at, u.last_login_at,
              b.name AS business_name, p.code AS plan_code, s.status AS sub_status,
              (SELECT SUM(credits) FROM ai_usage a WHERE a.user_id = u.id AND a.created_at >= NOW(3) - INTERVAL 30 DAY) AS credits,
              (SELECT COUNT(*) FROM products pr JOIN businesses bb ON bb.id = pr.business_id WHERE bb.user_id = u.id AND pr.deleted_at IS NULL) AS products
         FROM users u
         LEFT JOIN businesses b ON b.id = (SELECT MIN(id) FROM businesses WHERE user_id = u.id)
         LEFT JOIN (${LATEST_SUB}) s ON s.user_id = u.id
         LEFT JOIN plans p ON p.id = s.plan_id
        WHERE u.deleted_at IS NULL AND (? = '' OR u.email LIKE ? OR u.name LIKE ? OR b.name LIKE ?)
        ORDER BY u.created_at DESC LIMIT 100`,
      [search.trim(), like, like, like]
    )
    return rows.map(r => ({
      publicId: r.public_id, email: r.email, name: r.name, role: r.role, emailVerified: r.email_verified_at !== null,
      createdAt: iso(r.created_at), lastLoginAt: iso(r.last_login_at), business: r.business_name,
      plan: r.plan_code ?? 'gratis', subscriptionStatus: r.sub_status, credits30: Number(r.credits ?? 0), products: Number(r.products)
    }))
  },

  async plans () {
    const rows = await query<{ code: string, name: string, description: string, price_clp: number, bullets: string[], features: string[], limits: Record<string, number>, highlighted: number, active: number, subscribers: number }>(
      `SELECT p.*, (SELECT COUNT(*) FROM (${LATEST_SUB}) s WHERE s.plan_id = p.id AND s.status IN ('activa','impaga','trial')) AS subscribers
         FROM plans p ORDER BY p.sort_order, p.price_clp`
    )
    return rows.map(r => ({
      code: r.code, name: r.name, description: r.description, priceClp: Number(r.price_clp), bullets: r.bullets, features: r.features,
      limits: r.limits, highlighted: r.highlighted === 1, active: r.active === 1, subscribers: Number(r.subscribers)
    }))
  },

  /** Los cambios de precio aplican a nuevas altas y a las próximas renovaciones. */
  async updatePlan (adminId: number, code: string, input: z.infer<typeof planUpdateSchema>) {
    const res = await execute(
      'UPDATE plans SET name = ?, description = ?, price_clp = ?, bullets = ?, features = ?, limits = ?, highlighted = ?, active = ? WHERE code = ?',
      [input.name, input.description, input.priceClp, JSON.stringify(input.bullets), JSON.stringify(input.features), JSON.stringify(input.limits), input.highlighted ? 1 : 0, input.active ? 1 : 0, code]
    )
    if (res.affectedRows === 0) throw notFound('Ese plan no existe.')
    await audit({ userId: adminId, actor: 'admin', action: 'admin.plan_actualizado', entity: 'plan', entityId: code, meta: input })
    return await AdminLogic.plans()
  },

  async payments () {
    const rows = await query<{ public_id: string, email: string, plan_name: string, kind: string, amount_clp: number, status: string, provider: string, paid_at: Date | null, created_at: Date }>(
      `SELECT pay.public_id, u.email, p.name AS plan_name, pay.kind, pay.amount_clp, pay.status, pay.provider, pay.paid_at, pay.created_at
         FROM payments pay JOIN users u ON u.id = pay.user_id JOIN plans p ON p.id = pay.plan_id ORDER BY pay.created_at DESC LIMIT 100`
    )
    return rows.map(r => ({ publicId: r.public_id, email: r.email, plan: r.plan_name, kind: r.kind, amountClp: Number(r.amount_clp), status: r.status, provider: r.provider, paidAt: iso(r.paid_at), createdAt: iso(r.created_at) }))
  },

  async businesses () {
    const rows = await query<{ public_id: string, name: string, stage: string, category: string | null, email: string, products: number, created_at: Date }>(
      `SELECT b.public_id, b.name, b.stage, b.category, u.email, b.created_at,
              (SELECT COUNT(*) FROM products p WHERE p.business_id = b.id AND p.deleted_at IS NULL) AS products
         FROM businesses b JOIN users u ON u.id = b.user_id ORDER BY b.created_at DESC LIMIT 100`
    )
    return rows.map(r => ({ publicId: r.public_id, name: r.name, stage: r.stage, category: r.category, owner: r.email, products: Number(r.products), createdAt: iso(r.created_at) }))
  },

  /** Correos "enviados" en modo local (verificación, recuperar contraseña). */
  async outbox () {
    const rows = await query<{ id: number, to_email: string, subject: string, template: string, body_text: string, created_at: Date }>(
      'SELECT id, to_email, subject, template, body_text, created_at FROM outbox_emails ORDER BY id DESC LIMIT 50'
    )
    return rows.map(r => ({ id: r.id, to: r.to_email, subject: r.subject, template: r.template, body: r.body_text, createdAt: iso(r.created_at) }))
  }
}
