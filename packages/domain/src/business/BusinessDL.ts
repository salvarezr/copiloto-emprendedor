import { type Executor, execute, getPool, queryOne } from '@copiloto/backend-shared'

export interface BusinessRow {
  id: number
  public_id: string
  user_id: number
  name: string
  stage: 'idea' | 'activo'
  onboarding_path: 'A' | 'B'
  category: string | null
  description: string | null
  target_customer: string | null
  comuna: string | null
  region: string | null
  weekly_hours: number | null
  budget_clp: number | null
  hourly_rate_clp: number | null
  target_margin_pct: number
  premium_margin_pct: number
  monthly_units_estimate: number | null
  vat_mode: 'sin_iva' | 'con_iva'
  round_prices: number
  onboarding_completed_at: Date | null
  created_at: Date
}

/** Columnas editables y su nombre en la BD. */
export const BUSINESS_COLUMNS = {
  name: 'name',
  stage: 'stage',
  category: 'category',
  description: 'description',
  targetCustomer: 'target_customer',
  comuna: 'comuna',
  region: 'region',
  weeklyHours: 'weekly_hours',
  budgetClp: 'budget_clp',
  hourlyRateClp: 'hourly_rate_clp',
  targetMarginPct: 'target_margin_pct',
  premiumMarginPct: 'premium_margin_pct',
  monthlyUnitsEstimate: 'monthly_units_estimate',
  vatMode: 'vat_mode',
  roundPrices: 'round_prices'
} as const

export type BusinessField = keyof typeof BUSINESS_COLUMNS

export const BusinessDL = {
  /** El emprendimiento "actual" del usuario: el más antiguo (el MVP usa uno por usuario). */
  async findCurrentByUser (userId: number, conn: Executor = getPool()): Promise<BusinessRow | null> {
    return await queryOne<BusinessRow>('SELECT * FROM businesses WHERE user_id = ? ORDER BY created_at, id LIMIT 1', [userId], conn)
  },

  async findById (businessId: number, conn: Executor = getPool()): Promise<BusinessRow | null> {
    return await queryOne<BusinessRow>('SELECT * FROM businesses WHERE id = ?', [businessId], conn)
  },

  async create (data: Record<string, unknown> & { public_id: string, user_id: number }, conn: Executor = getPool()): Promise<number> {
    const columns = Object.keys(data)
    const result = await execute(
      `INSERT INTO businesses (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
      columns.map(column => data[column]),
      conn
    )
    return result.insertId
  },

  async update (businessId: number, changes: Partial<Record<BusinessField, unknown>>): Promise<void> {
    const entries = Object.entries(changes).filter(([, value]) => value !== undefined) as Array<[BusinessField, unknown]>
    if (entries.length === 0) return
    await execute(
      `UPDATE businesses SET ${entries.map(([field]) => `${BUSINESS_COLUMNS[field]} = ?`).join(', ')} WHERE id = ?`,
      [...entries.map(([field, value]) => (field === 'roundPrices' ? (value === true ? 1 : 0) : value)), businessId]
    )
  }
}
