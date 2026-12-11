import { AppError } from '@copiloto/backend-shared'
import { MockAIProvider } from './providers/mock/MockAIProvider'
import type { AIProvider } from './types'

export interface AIConfig {
  enabled: boolean
  provider: 'mock' | 'anthropic' | 'openai'
  models: { economico: string, avanzado: string }
}

export function aiConfig (): AIConfig {
  const provider = process.env.AI_PROVIDER ?? 'mock'
  if (provider !== 'mock' && provider !== 'anthropic' && provider !== 'openai') throw new Error(`AI_PROVIDER inválido: ${provider}`)
  return {
    enabled: process.env.AI_ENABLED !== 'false',
    provider,
    models: {
      economico: process.env.AI_MODEL_ECONOMICO ?? (provider === 'mock' ? 'mock-economico' : ''),
      avanzado: process.env.AI_MODEL_AVANZADO ?? (provider === 'mock' ? 'mock-avanzado' : '')
    }
  }
}

let cached: AIProvider | null = null

/**
 * Proveedor según configuración. Anthropic y OpenAI se implementan en la Fase 5,
 * solo cuando existan credenciales autorizadas: hasta entonces fallan explícitamente.
 */
export function getAIProvider (): AIProvider {
  const config = aiConfig()
  if (!config.enabled) throw new AppError(503, 'ia_deshabilitada', 'El copiloto está en mantención. Vuelve a intentarlo en un rato.')
  if (cached?.name === config.provider) return cached
  switch (config.provider) {
    case 'mock':
      cached = new MockAIProvider()
      return cached
    case 'anthropic':
    case 'openai':
      throw new Error(`AI_PROVIDER=${config.provider} todavía no está implementado (Fase 5). Usa AI_PROVIDER=mock.`)
  }
}
