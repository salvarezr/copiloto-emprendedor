import { api } from './http'

export type ContentType = 'instagram' | 'facebook' | 'whatsapp' | 'descripcion' | 'promocion' | 'cotizacion' | 'respuesta' | 'argumentos'
export type Tone = 'cercano' | 'formal' | 'entusiasta'

export interface GeneratedContent { publicId: string, type: ContentType, tone: Tone, body: string, product: string | null, createdAt?: string }

export interface ResearchSummary { publicId: string, title: string, product: string | null, refCount: number, updatedAt: string }

export interface PriceRef {
  publicId: string
  title: string
  price: number
  priceType: 'publicado' | 'vendido'
  sourceName: string
  url: string | null
  attributes: Record<string, string>
  isComparable: boolean
  reason: string | null
  origin: 'usuario' | 'busqueda' | 'busqueda_simulada'
  observedAt: string
}

export interface Stat { count: number, min: number, max: number, mean: number, median: number }

export interface Research {
  publicId: string
  title: string
  attributes: Record<string, string | null>
  product: { publicId: string, name: string, currentPrice: number | null, suggestedPrice: number | null, minimumPrice: number } | null
  refs: PriceRef[]
  stats: { published: Stat | null, sold: Stat | null, excluded: number }
  hasSimulatedData: boolean
}

export interface RefInput {
  title: string
  price: number
  priceType: 'publicado' | 'vendido'
  sourceName: string
  url?: string | null
  isComparable: boolean
  reason?: string | null
  observedAt?: string
}

export const growthApi = {
  contents: async () => (await api<{ contents: GeneratedContent[] }>('/api/copilot/content')).contents,
  generate: async (body: { type: ContentType, productId?: string | null, tone: Tone, extra?: string | null }) =>
    (await api<{ content: GeneratedContent }>('/api/copilot/content/generate', { method: 'POST', body })).content,
  deleteContent: async (id: string) => await api(`/api/copilot/content/${id}`, { method: 'DELETE' }),

  research: async () => (await api<{ research: ResearchSummary[] }>('/api/copilot/research')).research,
  researchOne: async (id: string) => (await api<{ research: Research }>(`/api/copilot/research/${id}`)).research,
  createResearch: async (body: { title: string, productId?: string | null, attributes: Record<string, string | null> }) =>
    (await api<{ research: Research }>('/api/copilot/research', { method: 'POST', body })).research,
  deleteResearch: async (id: string) => await api(`/api/copilot/research/${id}`, { method: 'DELETE' }),
  addRef: async (id: string, body: RefInput) => (await api<{ research: Research }>(`/api/copilot/research/${id}/refs`, { method: 'POST', body })).research,
  updateRef: async (id: string, refId: string, body: { isComparable: boolean, reason?: string | null }) =>
    (await api<{ research: Research }>(`/api/copilot/research/${id}/refs/${refId}`, { method: 'PATCH', body })).research,
  removeRef: async (id: string, refId: string) => (await api<{ research: Research }>(`/api/copilot/research/${id}/refs/${refId}`, { method: 'DELETE' })).research,
  search: async (id: string) => await api<{ added: number, fromCache: boolean, research: Research }>(`/api/copilot/research/${id}/search`, { method: 'POST' })
}

export const growthKeys = {
  contents: ['contents'] as const,
  research: ['research'] as const,
  researchOne: (id: string) => ['research', id] as const
}
