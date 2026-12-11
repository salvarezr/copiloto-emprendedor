import { api } from './http'
import type { PriceLevel, PriceEvaluation } from './catalog'

export interface Idea {
  publicId: string
  title: string
  what: string
  who: string
  need: string
  investmentLevel: 'baja' | 'media' | 'alta'
  investmentNote: string
  competition: string
  differentiation: string
  priceReference: string
  validation: string[]
  assumptions: string[]
  status: 'sugerida' | 'me_interesa' | 'validando' | 'descartada'
}

export type UiBlock =
  | { type: 'price', data: { productId: string, product: string, unitCost: number, prices: Record<'minimo' | 'objetivo' | 'premium', PriceLevel>, current: PriceEvaluation | null, warnings: Array<{ code: string, message: string }>, channel: string | null } }
  | { type: 'action', actionId: string, kind: 'crear_producto' | 'actualizar_precio' | 'confirmar_dato', title: string, description: string, status: 'pendiente' | 'aceptada' | 'rechazada' }
  | { type: 'content', data: { contentId: string, contentType: string, body: string, product: string | null } }
  | { type: 'ideas', data: { ideas: Idea[] } }
  | { type: 'insights', data: { insights: Array<{ id: string, severity: 'alerta' | 'atencion' | 'oportunidad', title: string, text: string, action?: { label: string, to: string } }> } }
  | { type: 'research', data: { researchId: string, title: string, comparableCount: number, stats: { count: number, min: number, max: number, mean: number, median: number } | null, simulated: boolean } }
  | { type: 'suggestions', items: string[] }

export interface Message {
  publicId: string
  role: 'user' | 'assistant'
  content: string
  blocks: UiBlock[]
  createdAt: string
  pending?: boolean
}

export interface ConversationSummary { publicId: string, title: string, messageCount: number, lastMessageAt: string }

export interface Usage {
  plan: { code: string, name: string, status: string }
  credits: { used: number, limit: number }
  research: { used: number, limit: number }
}

export const copilotApi = {
  conversations: async () => (await api<{ conversations: ConversationSummary[] }>('/api/copilot/conversations')).conversations,
  createConversation: async () => (await api<{ conversation: { publicId: string, title: string } }>('/api/copilot/conversations', { method: 'POST' })).conversation,
  conversation: async (id: string) => await api<{ conversation: { publicId: string, title: string }, messages: Message[] }>(`/api/copilot/conversations/${id}`),
  deleteConversation: async (id: string) => await api(`/api/copilot/conversations/${id}`, { method: 'DELETE' }),
  send: async (id: string, text: string, screen: { path?: string, productId?: string }) =>
    await api<{ userMessage: Message, assistantMessage: Message, credits: Usage['credits'] }>(`/api/copilot/conversations/${id}/messages`, { method: 'POST', body: { text, screen } }),
  accept: async (actionId: string) => await api<{ message: string }>(`/api/copilot/actions/${actionId}/accept`, { method: 'POST' }),
  reject: async (actionId: string) => await api<{ message: string }>(`/api/copilot/actions/${actionId}/reject`, { method: 'POST' }),
  usage: async () => await api<Usage>('/api/copilot/usage/me'),
  ideas: async () => (await api<{ ideas: Idea[] }>('/api/copilot/ideas')).ideas,
  generateIdeas: async () => (await api<{ ideas: Idea[] }>('/api/copilot/ideas/generate', { method: 'POST' })).ideas,
  setIdeaStatus: async (id: string, status: Idea['status']) => await api(`/api/copilot/ideas/${id}`, { method: 'PATCH', body: { status } })
}

export const copilotKeys = {
  conversations: ['conversations'] as const,
  conversation: (id: string) => ['conversation', id] as const,
  usage: ['usage'] as const,
  ideas: ['ideas'] as const
}
