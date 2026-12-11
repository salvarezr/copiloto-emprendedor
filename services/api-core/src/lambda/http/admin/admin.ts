import { httpHandler, parseInput, requireUser } from '@copiloto/backend-shared'
import { AdminLogic, planUpdateSchema, settingsSchema } from '../../../businessLogic/AdminLogic'

// Todos los endpoints del panel exigen rol admin (lo valida httpHandler).
const admin = { auth: 'admin' as const }

export const metrics = httpHandler(async () => ({ body: await AdminLogic.metrics() }), admin)
export const users = httpHandler(async (req) => ({ body: { users: await AdminLogic.users(req.query.q ?? '') } }), admin)
export const businesses = httpHandler(async () => ({ body: { businesses: await AdminLogic.businesses() } }), admin)
export const plans = httpHandler(async () => ({ body: { plans: await AdminLogic.plans() } }), admin)
export const updatePlan = httpHandler(async (req) => ({
  body: { plans: await AdminLogic.updatePlan(requireUser(req).id, req.params.code ?? '', parseInput(planUpdateSchema, req.body)) }
}), admin)
export const payments = httpHandler(async () => ({ body: { payments: await AdminLogic.payments() } }), admin)
export const outbox = httpHandler(async () => ({ body: { emails: await AdminLogic.outbox() } }), admin)
export const settings = httpHandler(async () => ({ body: { settings: await AdminLogic.settings() } }), admin)
export const updateSettings = httpHandler(async (req) => ({
  body: { settings: await AdminLogic.updateSettings(requireUser(req).id, parseInput(settingsSchema, req.body)) }
}), admin)
