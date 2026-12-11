import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { env } from '@copiloto/backend-shared'

/** Evento normalizado que llega por webhook (cada proveedor se adapta a este formato). */
export interface PaymentEvent {
  id: string
  type: 'payment.approved' | 'payment.rejected'
  paymentId: string
  amountClp: number
  occurredAt: string
}

export interface CheckoutRequest { paymentPublicId: string, checkoutToken: string, amountClp: number, description: string }

export interface PaymentProvider {
  readonly name: 'mock' | 'flow' | 'mercadopago'
  /** URL a la que se envía al usuario para pagar. */
  createCheckout: (req: CheckoutRequest) => Promise<{ url: string }>
  /** Valida la firma y devuelve el evento. null si la firma no es válida. */
  parseWebhook: (rawBody: string, signature: string | undefined) => PaymentEvent | null
}

function secret (): string {
  const value = process.env.PAYMENT_WEBHOOK_SECRET ?? ''
  if (value.length < 32) throw new Error('PAYMENT_WEBHOOK_SECRET debe tener al menos 32 caracteres')
  return value
}

export const signPayload = (rawBody: string): string => createHmac('sha256', secret()).update(rawBody).digest('hex')

/**
 * Pasarela simulada (solo local): el "checkout" es una pantalla de la propia app que
 * aprueba o rechaza, y el resultado llega como un webhook firmado con HMAC-SHA256,
 * igual que llegaría desde un proveedor real. No se realizan cobros.
 */
class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock' as const

  async createCheckout (req: CheckoutRequest): Promise<{ url: string }> {
    return { url: `${env.appUrl}/checkout/simulado?token=${encodeURIComponent(req.checkoutToken)}` }
  }

  parseWebhook (rawBody: string, signature: string | undefined): PaymentEvent | null {
    if (signature === undefined || !/^[a-f0-9]{64}$/.test(signature)) return null
    const expected = Buffer.from(signPayload(rawBody), 'hex')
    const received = Buffer.from(signature, 'hex')
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null
    try {
      const event = JSON.parse(rawBody) as PaymentEvent
      return typeof event.id === 'string' && typeof event.paymentId === 'string' ? event : null
    } catch {
      return null
    }
  }
}

export function buildMockEvent (paymentPublicId: string, approved: boolean, amountClp: number): { rawBody: string, signature: string } {
  const event: PaymentEvent = { id: `evt_${randomUUID()}`, type: approved ? 'payment.approved' : 'payment.rejected', paymentId: paymentPublicId, amountClp, occurredAt: new Date().toISOString() }
  const rawBody = JSON.stringify(event)
  return { rawBody, signature: signPayload(rawBody) }
}

export function getPaymentProvider (): PaymentProvider {
  const name = process.env.PAYMENT_PROVIDER ?? 'mock'
  if (name === 'mock') {
    if (!env.isLocal) throw new Error('PAYMENT_PROVIDER=mock solo está permitido en local')
    return new MockPaymentProvider()
  }
  throw new Error(`PAYMENT_PROVIDER "${name}" todavía no está implementado (Fase 6). Usa PAYMENT_PROVIDER=mock.`)
}
