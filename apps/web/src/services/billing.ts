import { api } from './http'

export interface Plan {
  code: string
  name: string
  description: string
  priceClp: number
  interval: 'mes'
  features: string[]
  bullets: string[]
  limits: Record<string, number>
  highlighted: boolean
}

export interface BillingOverview {
  effectivePlan: { code: string, name: string, priceClp: number, status: 'gratis' | 'trial' | 'activa' | 'impaga' | 'cancelada', periodEnd: string | null, limits: Record<string, number>, features: string[] }
  subscription: { status: 'trial' | 'activa' | 'impaga' | 'cancelada', planCode: string, planName: string, periodEnd: string | null, cancelAtPeriodEnd: boolean, pendingPlanCode: string | null } | null
  payments: Array<{ publicId: string, kind: 'alta' | 'renovacion' | 'cambio', amountClp: number, status: 'aprobado' | 'rechazado', planName: string, paidAt: string | null, createdAt: string }>
}

export const billingApi = {
  plans: async () => (await api<{ plans: Plan[] }>('/api/billing/plans')).plans,
  overview: async () => await api<BillingOverview>('/api/billing/subscription'),
  change: async (planCode: string) => await api<{ checkoutUrl?: string, scheduled?: boolean, message: string }>('/api/billing/subscription/change', { method: 'POST', body: { planCode } }),
  cancel: async () => await api<{ message: string }>('/api/billing/subscription/cancel', { method: 'POST' }),
  resume: async () => await api<{ message: string }>('/api/billing/subscription/resume', { method: 'POST' }),
  checkout: async (token: string) => await api<{ paymentId: string, planName: string, amountClp: number, status: string, kind: string }>(`/api/billing/checkout/${encodeURIComponent(token)}`),
  completeMock: async (token: string, approved: boolean) => await api<{ status: 'aprobado' | 'rechazado' }>('/api/billing/mock-gateway/complete', { method: 'POST', body: { token, approved } })
}

export const billingKeys = { plans: ['plans'] as const, overview: ['billing'] as const }
