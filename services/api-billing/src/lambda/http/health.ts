import { env, httpHandler } from '@copiloto/backend-shared'

export const handler = httpHandler(async () => ({
  body: { ok: true, service: 'api-billing', stage: env.stage, paymentProvider: process.env.PAYMENT_PROVIDER ?? 'mock' }
}), { auth: 'public' })
