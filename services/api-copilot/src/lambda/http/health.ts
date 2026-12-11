import { env, httpHandler } from '@copiloto/backend-shared'

export const handler = httpHandler(async () => ({
  body: { ok: true, service: 'api-copilot', stage: env.stage, aiProvider: process.env.AI_PROVIDER ?? 'mock' }
}), { auth: 'public' })
