import { z } from 'zod'
import { httpHandler, parseInput, requireUser } from '@copiloto/backend-shared'
import { BillingService, WebhookService } from '../../businessLogic/BillingService'

// GET /subscription → plan efectivo, suscripción y pagos
export const overview = httpHandler(async (req) => ({ body: await BillingService.overview(requireUser(req).id) }))

// POST /subscription/change { planCode } → checkout o cambio programado
export const change = httpHandler(async (req) => {
  const { planCode } = parseInput(z.object({ planCode: z.string().min(2).max(30) }), req.body)
  return { body: await BillingService.changePlan(requireUser(req).id, planCode) }
})

export const cancel = httpHandler(async (req) => ({ body: await BillingService.cancel(requireUser(req).id) }))
export const resume = httpHandler(async (req) => ({ body: await BillingService.resume(requireUser(req).id) }))

// GET /checkout/{token} → datos para la pantalla de pago
export const checkoutInfo = httpHandler(async (req) => ({ body: await BillingService.checkoutInfo(requireUser(req).id, req.params.token ?? '') }))

// POST /mock-gateway/complete { token, approved } → solo pasarela simulada (local)
export const completeMock = httpHandler(async (req) => {
  const { token, approved } = parseInput(z.object({ token: z.string().min(20).max(100), approved: z.boolean() }), req.body)
  return { body: await BillingService.completeMockCheckout(requireUser(req).id, token, approved) }
})

// POST /webhooks/{provider} → público, autenticado por firma (no por sesión)
export const webhook = httpHandler(async (req) => ({
  body: await WebhookService.receive(req.params.provider ?? '', req.rawBody, req.headers['x-signature'])
}), { auth: 'public', parseJson: false })

// POST /admin/renewals/run → corre las renovaciones a mano (en AWS lo hace el cron diario)
export const runRenewals = httpHandler(async (req) => {
  const { asOf } = parseInput(z.object({ asOf: z.string().datetime().optional() }), req.body)
  return { body: await BillingService.runRenewals(asOf !== undefined ? new Date(asOf) : new Date()) }
}, { auth: 'admin' })

// Cron diario (schedule). Sin evento HTTP.
export const renewalsCron = async () => await BillingService.runRenewals()
