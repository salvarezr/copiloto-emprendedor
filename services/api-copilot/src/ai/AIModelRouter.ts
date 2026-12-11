import { aiConfig } from './AIProvider'
import type { Operation, Tier } from './types'

export interface Route {
  tier: Tier
  model: string
  /** Créditos que descuenta de la cuota mensual del plan. */
  credits: number
  maxTokens: number
}

/**
 * Enrutamiento por costo: por defecto el modelo económico. El avanzado solo para
 * operaciones que lo justifican y en planes que incluyen análisis avanzado.
 */
export const AIModelRouter = {
  route (operation: Operation, planFeatures: string[]): Route {
    const { models } = aiConfig()
    const advancedAllowed = planFeatures.includes('recomendaciones_avanzadas')
    const tier: Tier = operation === 'ideas' && advancedAllowed ? 'avanzado' : 'economico'
    return {
      tier,
      model: models[tier],
      credits: tier === 'avanzado' ? 3 : 1,
      maxTokens: operation === 'resumen' ? 400 : operation === 'contenido' ? 800 : 1200
    }
  }
}
