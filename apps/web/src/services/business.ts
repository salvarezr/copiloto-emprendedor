import { useQuery } from '@tanstack/react-query'
import { api, type ApiError } from './http'

export interface Business {
  publicId: string
  name: string
  stage: 'idea' | 'activo'
  onboardingPath: 'A' | 'B'
  category: string | null
  description: string | null
  targetCustomer: string | null
  comuna: string | null
  region: string | null
  weeklyHours: number | null
  budgetClp: number | null
  hourlyRateClp: number | null
  targetMarginPct: number
  premiumMarginPct: number
  monthlyUnitsEstimate: number | null
  vatMode: 'sin_iva' | 'con_iva'
  roundPrices: boolean
  onboardingCompletedAt: string | null
}

export type FactStatus = 'confirmado' | 'supuesto' | 'inferido' | 'investigado'
export type FactTopic = 'perfil' | 'habilidad' | 'interes' | 'recurso' | 'objetivo' | 'preferencia' | 'decision' | 'cliente' | 'producto' | 'mercado'

export interface Fact {
  publicId: string
  topic: FactTopic
  key: string
  label: string
  value: string
  status: FactStatus
  source: 'onboarding' | 'usuario' | 'copiloto' | 'investigacion' | 'calculo'
  confidence: number | null
  updatedAt: string | null
}

export type OnboardingA = {
  path: 'A'
  name?: string
  skills: string[]
  interests: string[]
  resources?: string
  weeklyHours: number
  budgetClp: number
  sellPreference: 'online' | 'presencial' | 'ambos'
  comuna?: string
  region?: string
}

export type OnboardingB = {
  path: 'B'
  businessName: string
  category: string
  whatYouSell: string
  channels: string[]
  targetCustomer?: string
  comuna?: string
  region?: string
  monthlyUnits?: number | null
}

export const businessApi = {
  get: async () => (await api<{ business: Business | null }>('/api/core/business')).business,
  onboarding: async (body: OnboardingA | OnboardingB) => (await api<{ business: Business }>('/api/core/onboarding', { method: 'POST', body })).business,
  update: async (body: Partial<Business>) => (await api<{ business: Business }>('/api/core/business', { method: 'PATCH', body })).business,
  memory: async () => (await api<{ facts: Fact[] }>('/api/core/business/memory')).facts,
  createFact: async (body: { topic: FactTopic, label: string, value: string }) => (await api<{ fact: Fact }>('/api/core/business/memory', { method: 'POST', body })).fact,
  updateFact: async (id: string, body: { label?: string, value?: string, confirm?: boolean }) =>
    (await api<{ fact: Fact }>(`/api/core/business/memory/${id}`, { method: 'PATCH', body })).fact,
  deleteFact: async (id: string) => await api(`/api/core/business/memory/${id}`, { method: 'DELETE' })
}

export const businessKey = ['business'] as const
export const memoryKey = ['memory'] as const

export function useBusiness () {
  return useQuery<Business | null, ApiError>({ queryKey: businessKey, queryFn: businessApi.get, staleTime: 60_000 })
}

export const REGIONS = [
  'Arica y Parinacota', 'Tarapacá', 'Antofagasta', 'Atacama', 'Coquimbo', 'Valparaíso', 'Metropolitana',
  "O'Higgins", 'Maule', 'Ñuble', 'Biobío', 'La Araucanía', 'Los Ríos', 'Los Lagos', 'Aysén', 'Magallanes'
]
