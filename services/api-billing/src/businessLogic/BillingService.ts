import { randomUUID } from 'node:crypto'
import { AppError, type Executor, audit, badRequest, conflict, execute, generateToken, logger, notFound, query, queryOne, withTransaction } from '@copiloto/backend-shared'
import { PlanLogic, SubscriptionLogic, iso } from '@copiloto/domain'
import { type PaymentEvent, buildMockEvent, getPaymentProvider } from '../servicesLayer/payments/PaymentProvider'

interface PlanRow { id: number, code: string, name: string, price_clp: number, active: number }
interface PaymentRow { id: number, public_id: string, user_id: number, subscription_id: number | null, plan_id: number, kind: 'alta' | 'renovacion' | 'cambio', amount_clp: number, status: 'pendiente' | 'aprobado' | 'rechazado', checkout_token: string | null }

async function planByCode (code: string): Promise<PlanRow> {
  const plan = await queryOne<PlanRow>('SELECT id, code, name, price_clp, active FROM plans WHERE code = ?', [code])
  if (plan === null || plan.active !== 1) throw notFound('Ese plan no está disponible.')
  return plan
}

const addMonth = (from: Date): Date => { const d = new Date(from); d.setUTCMonth(d.getUTCMonth() + 1); return d }

async function createPayment (userId: number, plan: PlanRow, kind: PaymentRow['kind'], subscriptionId: number | null) {
  const provider = getPaymentProvider()
  const publicId = randomUUID()
  const token = generateToken()
  await execute(
    'INSERT INTO payments (public_id, user_id, subscription_id, plan_id, kind, amount_clp, provider, checkout_token) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [publicId, userId, subscriptionId, plan.id, kind, plan.price_clp, provider.name, token]
  )
  const { url } = await provider.createCheckout({ paymentPublicId: publicId, checkoutToken: token, amountClp: Number(plan.price_clp), description: `Plan ${plan.name}` })
  return { paymentId: publicId, checkoutUrl: url }
}

export const BillingService = {
  async overview (userId: number) {
    const [plan, sub, payments] = await Promise.all([
      PlanLogic.getEffectivePlan(userId),
      SubscriptionLogic.latest(userId),
      query<{ public_id: string, kind: string, amount_clp: number, status: string, plan_name: string, paid_at: Date | null, created_at: Date }>(
        `SELECT pay.public_id, pay.kind, pay.amount_clp, pay.status, p.name AS plan_name, pay.paid_at, pay.created_at
           FROM payments pay JOIN plans p ON p.id = pay.plan_id WHERE pay.user_id = ? AND pay.status <> 'pendiente' ORDER BY pay.created_at DESC LIMIT 24`,
        [userId]
      )
    ])
    return {
      effectivePlan: plan,
      subscription: sub === null
        ? null
        : {
            status: sub.status,
            planCode: sub.plan_code,
            planName: sub.plan_name,
            periodEnd: iso(sub.current_period_end),
            cancelAtPeriodEnd: sub.cancel_at_period_end === 1,
            pendingPlanCode: sub.pending_plan_code
          },
      payments: payments.map(p => ({ publicId: p.public_id, kind: p.kind, amountClp: Number(p.amount_clp), status: p.status, planName: p.plan_name, paidAt: iso(p.paid_at), createdAt: iso(p.created_at) }))
    }
  },

  /**
   * Cambiar de plan:
   * - subir (o venir de Gratis/prueba) → checkout inmediato
   * - bajar a otro plan pagado → se aplica al final del período (sin prorrateos en el MVP)
   * - bajar a Gratis → equivale a cancelar al final del período
   */
  async changePlan (userId: number, planCode: string): Promise<{ checkoutUrl?: string, scheduled?: boolean, message: string }> {
    const target = await planByCode(planCode)
    const sub = await SubscriptionLogic.latest(userId)
    const paying = sub !== null && (sub.status === 'activa' || sub.status === 'impaga')

    if (target.price_clp === 0) {
      if (!paying) throw badRequest('Ya estás en el plan Gratis.')
      await BillingService.cancel(userId)
      return { scheduled: true, message: 'Tu plan pasará a Gratis al final del período pagado.' }
    }
    if (paying && sub.plan_code === target.code) {
      if (sub.cancel_at_period_end === 1 || sub.pending_plan_id !== null) {
        await execute('UPDATE subscriptions SET cancel_at_period_end = 0, pending_plan_id = NULL WHERE id = ?', [sub.id])
        return { message: `Seguirás en el plan ${target.name}.` }
      }
      throw conflict(`Ya estás en el plan ${target.name}.`)
    }
    if (paying && Number(target.price_clp) < Number(sub.plan_price)) {
      await execute('UPDATE subscriptions SET pending_plan_id = ?, cancel_at_period_end = 0 WHERE id = ?', [target.id, sub.id])
      await audit({ userId, actor: 'usuario', action: 'billing.bajada_programada', meta: { to: target.code } })
      return { scheduled: true, message: `Pasarás al plan ${target.name} al final del período pagado.` }
    }
    const checkout = await createPayment(userId, target, paying ? 'cambio' : 'alta', paying ? sub.id : null)
    return { checkoutUrl: checkout.checkoutUrl, message: 'Te llevamos al pago.' }
  },

  async cancel (userId: number): Promise<{ message: string }> {
    const sub = await SubscriptionLogic.latest(userId)
    if (sub === null || sub.status === 'cancelada') throw badRequest('No tienes una suscripción activa.')
    if (sub.status === 'trial') {
      await execute("UPDATE subscriptions SET status = 'cancelada', canceled_at = NOW(3), current_period_end = NOW(3) WHERE id = ?", [sub.id])
      await audit({ userId, actor: 'usuario', action: 'billing.prueba_cancelada' })
      return { message: 'Terminaste tu prueba. Sigues en el plan Gratis con todos tus datos.' }
    }
    await execute('UPDATE subscriptions SET cancel_at_period_end = 1, pending_plan_id = NULL WHERE id = ?', [sub.id])
    await audit({ userId, actor: 'usuario', action: 'billing.cancelacion_programada' })
    return { message: `Tu suscripción terminará el ${new Date(sub.current_period_end).toLocaleDateString('es-CL')}. Hasta entonces mantienes tu plan.` }
  },

  async resume (userId: number): Promise<{ message: string }> {
    const sub = await SubscriptionLogic.latest(userId)
    if (sub === null || sub.status !== 'activa' || sub.cancel_at_period_end === 0) throw badRequest('No hay una cancelación pendiente.')
    await execute('UPDATE subscriptions SET cancel_at_period_end = 0 WHERE id = ?', [sub.id])
    return { message: '¡Qué bueno que te quedas! Tu suscripción sigue activa.' }
  },

  /** Datos para la pantalla de pago (solo del propio usuario y solo si está pendiente). */
  async checkoutInfo (userId: number, token: string) {
    const row = await queryOne<PaymentRow & { plan_name: string }>(
      'SELECT pay.*, p.name AS plan_name FROM payments pay JOIN plans p ON p.id = pay.plan_id WHERE pay.checkout_token = ? AND pay.user_id = ?',
      [token, userId]
    )
    if (row === null) throw notFound('Este pago no existe.')
    return { paymentId: row.public_id, planName: row.plan_name, amountClp: Number(row.amount_clp), status: row.status, kind: row.kind }
  },

  /** Pasarela simulada: el usuario aprueba o rechaza y se emite el webhook firmado. */
  async completeMockCheckout (userId: number, token: string, approved: boolean) {
    const info = await BillingService.checkoutInfo(userId, token)
    if (info.status !== 'pendiente') throw conflict('Este pago ya fue procesado.')
    const { rawBody, signature } = buildMockEvent(info.paymentId, approved, info.amountClp)
    await WebhookService.receive('mock', rawBody, signature)
    return { status: approved ? 'aprobado' : 'rechazado' }
  },

  /**
   * Renovaciones (cron diario). Cobra lo vencido, aplica bajadas y cancelaciones programadas,
   * termina pruebas y suscripciones impagas fuera de la gracia.
   */
  async runRenewals (asOf = new Date()) {
    const due = await query<{ user_id: number }>(
      "SELECT DISTINCT user_id FROM subscriptions WHERE status IN ('trial','activa','impaga') AND current_period_end <= ?",
      [asOf]
    )
    const summary = { renewed: 0, canceled: 0, trialsEnded: 0, unpaid: 0, failed: 0 }
    for (const { user_id: userId } of due) {
      try {
        const sub = await SubscriptionLogic.latest(userId)
        if (sub === null || new Date(sub.current_period_end) > asOf) continue
        if (sub.status === 'trial') {
          await execute("UPDATE subscriptions SET status = 'cancelada', canceled_at = ? WHERE id = ?", [asOf, sub.id])
          summary.trialsEnded++
          continue
        }
        if (sub.status === 'impaga') {
          if (new Date(sub.current_period_end).getTime() + 3 * 86_400_000 <= asOf.getTime()) {
            await execute("UPDATE subscriptions SET status = 'cancelada', canceled_at = ? WHERE id = ?", [asOf, sub.id])
            summary.canceled++
          }
          continue
        }
        if (sub.cancel_at_period_end === 1) {
          await execute("UPDATE subscriptions SET status = 'cancelada', canceled_at = ? WHERE id = ?", [asOf, sub.id])
          summary.canceled++
          continue
        }
        let planId = sub.plan_id
        if (sub.pending_plan_id !== null) {
          planId = sub.pending_plan_id
          await execute('UPDATE subscriptions SET plan_id = ?, pending_plan_id = NULL WHERE id = ?', [planId, sub.id])
        }
        const plan = await queryOne<PlanRow>('SELECT id, code, name, price_clp, active FROM plans WHERE id = ?', [planId])
        if (plan === null) continue
        // Mock: el cobro recurrente se aprueba salvo correos de prueba con "+rechazo".
        const user = await queryOne<{ email: string }>('SELECT email FROM users WHERE id = ?', [userId])
        const { paymentId } = await createPayment(userId, plan, 'renovacion', sub.id)
        const approved = !(user?.email ?? '').includes('+rechazo')
        const { rawBody, signature } = buildMockEvent(paymentId, approved, Number(plan.price_clp))
        await WebhookService.receive('mock', rawBody, signature)
        if (approved) summary.renewed++
        else summary.unpaid++
      } catch (err) {
        summary.failed++
        logger.error('Falló una renovación', { err, userId })
      }
    }
    return summary
  }
}

export const WebhookService = {
  /**
   * Recibe un webhook: valida firma, registra el evento (idempotencia por id) y lo aplica
   * en una transacción. Un evento repetido no se vuelve a aplicar.
   */
  async receive (providerName: string, rawBody: string, signature: string | undefined): Promise<{ status: 'procesado' | 'duplicado' }> {
    const provider = getPaymentProvider()
    if (provider.name !== providerName) throw notFound()
    const event = provider.parseWebhook(rawBody, signature)
    if (event === null) {
      logger.warn('Webhook con firma inválida', { provider: providerName })
      throw new AppError(401, 'firma_invalida', 'Firma inválida.')
    }

    const inserted = await execute(
      'INSERT IGNORE INTO webhook_events (provider, event_id, event_type, signature_valid, payload) VALUES (?, ?, ?, 1, ?)',
      [providerName, event.id, event.type, rawBody]
    )
    if (inserted.affectedRows === 0) {
      const previous = await queryOne<{ processed_at: Date | null }>('SELECT processed_at FROM webhook_events WHERE provider = ? AND event_id = ?', [providerName, event.id])
      if (previous?.processed_at !== null) return { status: 'duplicado' }
    }

    try {
      await withTransaction(async (conn) => { await applyEvent(conn, event) })
      await execute('UPDATE webhook_events SET processed_at = NOW(3), error = NULL WHERE provider = ? AND event_id = ?', [providerName, event.id])
      return { status: 'procesado' }
    } catch (err) {
      await execute('UPDATE webhook_events SET error = ? WHERE provider = ? AND event_id = ?', [String(err instanceof Error ? err.message : err).slice(0, 500), providerName, event.id])
      throw err
    }
  }
}

async function applyEvent (conn: Executor, event: PaymentEvent): Promise<void> {
  const payment = await queryOne<PaymentRow>('SELECT * FROM payments WHERE public_id = ? FOR UPDATE', [event.paymentId], conn)
  if (payment === null) throw new Error(`Pago ${event.paymentId} no encontrado`)
  if (payment.status !== 'pendiente') return
  if (Number(payment.amount_clp) !== event.amountClp) throw new Error('El monto del evento no coincide con el pago')

  if (event.type === 'payment.rejected') {
    await execute("UPDATE payments SET status = 'rechazado', raw = ? WHERE id = ?", [JSON.stringify(event), payment.id], conn)
    if (payment.kind === 'renovacion' && payment.subscription_id !== null) {
      await execute("UPDATE subscriptions SET status = 'impaga' WHERE id = ?", [payment.subscription_id], conn)
    }
    await audit({ userId: payment.user_id, actor: 'sistema', action: 'billing.pago_rechazado', entity: 'payment', entityId: payment.public_id }, conn)
    return
  }

  const now = new Date()
  await execute("UPDATE payments SET status = 'aprobado', paid_at = ?, provider_payment_id = ?, raw = ? WHERE id = ?", [now, event.id, JSON.stringify(event), payment.id], conn)
  const current = await SubscriptionLogic.latest(payment.user_id, conn, true)

  if (payment.kind === 'renovacion' && current !== null) {
    const start = new Date(current.current_period_end)
    await execute("UPDATE subscriptions SET status = 'activa', current_period_start = ?, current_period_end = ? WHERE id = ?", [start, addMonth(start), current.id], conn)
  } else if (current !== null && (current.status === 'activa' || current.status === 'impaga')) {
    // Subida de plan: se aplica de inmediato y parte un período nuevo (sin prorrateo en el MVP).
    await execute(
      "UPDATE subscriptions SET plan_id = ?, status = 'activa', current_period_start = ?, current_period_end = ?, cancel_at_period_end = 0, pending_plan_id = NULL WHERE id = ?",
      [payment.plan_id, now, addMonth(now), current.id], conn
    )
  } else {
    // Alta (desde Gratis o desde la prueba): la prueba se cierra y nace una suscripción pagada.
    if (current !== null && current.status === 'trial') {
      await execute("UPDATE subscriptions SET status = 'cancelada', canceled_at = ? WHERE id = ?", [now, current.id], conn)
    }
    const res = await execute(
      `INSERT INTO subscriptions (public_id, user_id, plan_id, status, provider, current_period_start, current_period_end)
       VALUES (?, ?, ?, 'activa', ?, ?, ?)`,
      [randomUUID(), payment.user_id, payment.plan_id, getPaymentProvider().name, now, addMonth(now)], conn
    )
    await execute('UPDATE payments SET subscription_id = ? WHERE id = ?', [res.insertId, payment.id], conn)
  }
  await audit({ userId: payment.user_id, actor: 'sistema', action: 'billing.pago_aprobado', entity: 'payment', entityId: payment.public_id, meta: { kind: payment.kind } }, conn)
}
