import { query } from '@copiloto/backend-shared'

export interface PlanRow {
  code: string
  name: string
  description: string
  price_clp: number
  billing_interval: 'mes'
  features: string[]
  bullets: string[]
  limits: Record<string, number>
  highlighted: number
}

export const PlanDL = {
  async listActive (): Promise<PlanRow[]> {
    return await query<PlanRow>(
      `SELECT code, name, description, price_clp, billing_interval, features, bullets, limits, highlighted
         FROM plans WHERE active = 1 ORDER BY sort_order, price_clp`
    )
  }
}
