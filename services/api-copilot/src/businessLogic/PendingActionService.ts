import { randomUUID } from 'node:crypto'
import { audit, conflict, execute, notFound, queryOne } from '@copiloto/backend-shared'
import { MemoryLogic, PricingLogic, ProductLogic } from '@copiloto/domain'

export type ActionKind = 'crear_producto' | 'actualizar_precio' | 'confirmar_dato'

export interface ActionPayloads {
  crear_producto: { name: string, type: 'producto' | 'servicio', currentPrice: number | null }
  actualizar_precio: { productId: string, productName: string, price: number }
  confirmar_dato: { factId: string, label: string, value: string }
}

interface ActionRow {
  id: number
  public_id: string
  business_id: number
  kind: ActionKind
  payload: ActionPayloads[ActionKind]
  status: 'pendiente' | 'aceptada' | 'rechazada'
}

/**
 * Todo lo que el copiloto quiera escribir pasa por aquí: queda pendiente
 * hasta que el usuario lo acepta. El negocio sale de la sesión, nunca del modelo.
 */
export const PendingActionService = {
  async create<K extends ActionKind> (businessId: number, conversationId: number | null, kind: K, payload: ActionPayloads[K]): Promise<string> {
    const publicId = randomUUID()
    await execute('INSERT INTO pending_actions (public_id, business_id, conversation_id, kind, payload) VALUES (?, ?, ?, ?, ?)',
      [publicId, businessId, conversationId, kind, JSON.stringify(payload)])
    return publicId
  },

  async require (businessId: number, publicId: string): Promise<ActionRow> {
    const row = await queryOne<ActionRow>('SELECT * FROM pending_actions WHERE business_id = ? AND public_id = ?', [businessId, publicId])
    if (row === null) throw notFound('Esa acción ya no existe.')
    if (row.status !== 'pendiente') throw conflict(row.status === 'aceptada' ? 'Esta acción ya fue aplicada.' : 'Esta acción ya fue descartada.')
    return row
  },

  async accept (userId: number, businessId: number, publicId: string): Promise<{ message: string }> {
    const action = await PendingActionService.require(businessId, publicId)
    let message: string
    switch (action.kind) {
      case 'crear_producto': {
        const p = action.payload as ActionPayloads['crear_producto']
        // El límite de productos del plan se valida aquí (puede responder 402 limite_plan).
        await ProductLogic.create(userId, businessId, {
          name: p.name, type: p.type, description: null, category: null, unitsPerBatch: 1, laborMinutesPerBatch: 0, wastePct: 0,
          packagingCost: 0, otherCosts: 0, currentPrice: p.currentPrice, status: 'activo'
        })
        message = `Agregué ${p.name} a tu catálogo. Completa sus materiales y tiempo en Productos para calcular su costo.`
        break
      }
      case 'actualizar_precio': {
        const p = action.payload as ActionPayloads['actualizar_precio']
        await PricingLogic.save(businessId, { productId: p.productId, apply: p.price }, 'copiloto')
        message = `Listo: ${p.productName} ahora se vende a $${p.price.toLocaleString('es-CL')}.`
        break
      }
      case 'confirmar_dato': {
        const p = action.payload as ActionPayloads['confirmar_dato']
        await MemoryLogic.update(businessId, p.factId, { confirm: true })
        message = 'Dato confirmado. Lo tendré en cuenta.'
        break
      }
    }
    await execute("UPDATE pending_actions SET status = 'aceptada', resolved_at = NOW(3) WHERE id = ?", [action.id])
    await audit({ userId, actor: 'usuario', action: `copiloto.accion_${action.kind}`, entity: 'pending_action', entityId: publicId })
    return { message }
  },

  async reject (userId: number, businessId: number, publicId: string): Promise<{ message: string }> {
    const action = await PendingActionService.require(businessId, publicId)
    if (action.kind === 'confirmar_dato') {
      // Si la inferencia era incorrecta, se borra para que no influya en futuras respuestas.
      const p = action.payload as ActionPayloads['confirmar_dato']
      await MemoryLogic.remove(businessId, p.factId).catch(() => undefined)
    }
    await execute("UPDATE pending_actions SET status = 'rechazada', resolved_at = NOW(3) WHERE id = ?", [action.id])
    await audit({ userId, actor: 'usuario', action: `copiloto.rechazo_${action.kind}`, entity: 'pending_action', entityId: publicId })
    return { message: 'Descartado. No hice ningún cambio.' }
  }
}
