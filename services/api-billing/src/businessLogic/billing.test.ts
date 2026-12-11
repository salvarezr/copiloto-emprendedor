import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closePool, execute, queryOne } from '@copiloto/backend-shared'
import { PlanLogic, SubscriptionLogic } from '@copiloto/domain'
import { createTestUser } from '@copiloto/domain/src/testing'
import { runMigrations, runSeed } from '../../../../db/scripts/lib'
import { buildMockEvent } from '../servicesLayer/payments/PaymentProvider'
import { BillingService, WebhookService } from './BillingService'

const tokenFrom = (url: string) => new URL(url).searchParams.get('token') ?? ''
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000)

beforeAll(async () => {
  await runMigrations({ reset: true, log: () => {} })
  await runSeed({ log: () => {} })
})
afterAll(async () => { await closePool() })

describe('suscripciones', () => {
  it('la prueba gratis da acceso a Crece por 14 días y una sola vez', async () => {
    const user = await createTestUser('trial')
    await SubscriptionLogic.startTrial(user.id)
    await SubscriptionLogic.startTrial(user.id)
    const plan = await PlanLogic.getEffectivePlan(user.id)
    expect(plan).toMatchObject({ code: 'crece', status: 'trial' })
    expect(await queryOne<{ n: number }>('SELECT COUNT(*) AS n FROM subscriptions WHERE user_id = ?', [user.id])).toEqual({ n: 1 })
  })

  it('checkout aprobado activa el plan; el webhook repetido no se aplica dos veces', async () => {
    const user = await createTestUser('alta')
    const { checkoutUrl } = await BillingService.changePlan(user.id, 'emprende')
    const info = await BillingService.checkoutInfo(user.id, tokenFrom(checkoutUrl!))
    expect(info).toMatchObject({ planName: 'Emprende', amountClp: 6990, status: 'pendiente' })

    const { rawBody, signature } = buildMockEvent(info.paymentId, true, 6990)
    expect(await WebhookService.receive('mock', rawBody, signature)).toEqual({ status: 'procesado' })
    expect(await WebhookService.receive('mock', rawBody, signature)).toEqual({ status: 'duplicado' })

    const plan = await PlanLogic.getEffectivePlan(user.id)
    expect(plan).toMatchObject({ code: 'emprende', status: 'activa' })
    expect((await BillingService.overview(user.id)).payments).toHaveLength(1)
  })

  it('rechaza webhooks con firma inválida o monto alterado', async () => {
    const user = await createTestUser('firma')
    const { checkoutUrl } = await BillingService.changePlan(user.id, 'crece')
    const info = await BillingService.checkoutInfo(user.id, tokenFrom(checkoutUrl!))
    const { rawBody } = buildMockEvent(info.paymentId, true, 10990)
    await expect(WebhookService.receive('mock', rawBody, 'f'.repeat(64))).rejects.toMatchObject({ status: 401 })

    const tampered = buildMockEvent(info.paymentId, true, 1)
    await expect(WebhookService.receive('mock', tampered.rawBody, tampered.signature)).rejects.toThrow(/monto/)
    expect((await PlanLogic.getEffectivePlan(user.id)).code).toBe('gratis')
  })

  it('el usuario no puede ver ni completar el checkout de otro', async () => {
    const owner = await createTestUser('dueno')
    const other = await createTestUser('otro')
    const { checkoutUrl } = await BillingService.changePlan(owner.id, 'pro')
    await expect(BillingService.completeMockCheckout(other.id, tokenFrom(checkoutUrl!), true)).rejects.toMatchObject({ status: 404 })
  })

  it('subir de plan es inmediato; bajar se programa para el fin del período', async () => {
    const user = await createTestUser('cambios')
    const first = await BillingService.changePlan(user.id, 'emprende')
    await BillingService.completeMockCheckout(user.id, tokenFrom(first.checkoutUrl!), true)

    const up = await BillingService.changePlan(user.id, 'pro')
    await BillingService.completeMockCheckout(user.id, tokenFrom(up.checkoutUrl!), true)
    expect((await PlanLogic.getEffectivePlan(user.id)).code).toBe('pro')

    const down = await BillingService.changePlan(user.id, 'crece')
    expect(down.scheduled).toBe(true)
    expect((await PlanLogic.getEffectivePlan(user.id)).code).toBe('pro')

    // Al vencer el período, la renovación aplica la bajada y cobra el plan nuevo.
    const result = await BillingService.runRenewals(inDays(32))
    expect(result.renewed).toBeGreaterThanOrEqual(1)
    const sub = await SubscriptionLogic.latest(user.id)
    expect(sub).toMatchObject({ plan_code: 'crece', status: 'activa' })
    expect(new Date(sub!.current_period_end).getTime()).toBeGreaterThan(inDays(50).getTime())
  })

  it('cancelar mantiene el plan hasta el fin del período y luego pasa a Gratis', async () => {
    const user = await createTestUser('cancela')
    const first = await BillingService.changePlan(user.id, 'emprende')
    await BillingService.completeMockCheckout(user.id, tokenFrom(first.checkoutUrl!), true)
    await BillingService.cancel(user.id)
    expect((await PlanLogic.getEffectivePlan(user.id)).code).toBe('emprende')
    await BillingService.runRenewals(inDays(32))
    expect((await SubscriptionLogic.latest(user.id))?.status).toBe('cancelada')
  })

  it('un cobro rechazado deja la suscripción impaga con 3 días de gracia', async () => {
    const user = await createTestUser('rechazo')
    await execute('UPDATE users SET email = ? WHERE id = ?', [`pago+rechazo-${user.id}@test.cl`, user.id])
    const first = await BillingService.changePlan(user.id, 'emprende')
    await BillingService.completeMockCheckout(user.id, tokenFrom(first.checkoutUrl!), true)
    // Se fuerza el vencimiento para que la renovación ocurra "hoy".
    await execute('UPDATE subscriptions SET current_period_end = NOW(3) - INTERVAL 1 HOUR WHERE user_id = ?', [user.id])
    const result = await BillingService.runRenewals(new Date())
    expect(result.unpaid).toBe(1)
    const plan = await PlanLogic.getEffectivePlan(user.id)
    expect(plan).toMatchObject({ code: 'emprende', status: 'impaga' })
  })

  it('una prueba vencida pasa a Gratis sin borrar datos', async () => {
    const user = await createTestUser('vence')
    await SubscriptionLogic.startTrial(user.id)
    await BillingService.runRenewals(inDays(15))
    expect((await PlanLogic.getEffectivePlan(user.id)).code).toBe('gratis')
  })
})
