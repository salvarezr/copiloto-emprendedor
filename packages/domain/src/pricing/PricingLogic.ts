import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { badRequest, execute, query } from '@copiloto/backend-shared'
import { BusinessDL, type BusinessRow } from '../business/BusinessDL'
import { type Channel, CatalogLogic } from '../catalog/CatalogLogic'
import { type Product, ProductLogic } from '../products/ProductLogic'
import { iso, toNumber } from '../shared'
import { type PriceEvaluation, type PricingInput, type PricingResult, calculatePricing, evaluatePrice, simulateDiscount } from './engine'

export const calculateSchema = z.object({
  productId: z.string().uuid('Elige un producto.'),
  /** public id del canal, 'ninguno' para venta directa u omitido para usar el canal por defecto. */
  channelId: z.string().optional(),
  targetMarginPct: z.coerce.number().min(0).max(90).optional(),
  premiumMarginPct: z.coerce.number().min(0).max(90).optional()
})

export const saveSchema = calculateSchema.extend({
  /** Precio que se adopta como precio actual del producto. */
  apply: z.union([z.enum(['minimo', 'objetivo', 'premium']), z.coerce.number().int().min(1).max(100_000_000)]).optional()
})

export const simulateSchema = z.object({
  productId: z.string().uuid(),
  channelId: z.string().optional(),
  price: z.coerce.number().int().min(1, 'Indica un precio.').max(100_000_000),
  discountPct: z.coerce.number().min(0).max(90, 'El descuento no puede superar 90%.')
})

/** Borrador sin guardar (vista previa mientras se edita un producto). */
export const previewSchema = z.object({
  unitsPerBatch: z.coerce.number().positive().max(100_000),
  laborMinutesPerBatch: z.coerce.number().int().min(0).max(100_000),
  wastePct: z.coerce.number().min(0).max(90),
  packagingCost: z.coerce.number().int().min(0).max(10_000_000),
  otherCosts: z.coerce.number().int().min(0).max(10_000_000),
  materials: z.array(z.object({ materialId: z.string().uuid(), quantity: z.coerce.number().positive().max(1_000_000) })).max(40)
})

export interface PricingContext {
  business: BusinessRow
  fixedCostsTotal: number
  channels: Channel[]
}

async function loadContext (businessId: number): Promise<PricingContext> {
  const [business, fixed, channels] = await Promise.all([
    BusinessDL.findById(businessId), CatalogLogic.listFixedCosts(businessId), CatalogLogic.listChannels(businessId)
  ])
  if (business === null) throw badRequest('El emprendimiento no existe.')
  return { business, fixedCostsTotal: fixed.total, channels }
}

function pickChannel (ctx: PricingContext, channelId: string | undefined): Channel | null {
  if (channelId === 'ninguno') return null
  if (channelId === undefined || channelId === '') return ctx.channels.find(c => c.isDefault) ?? null
  const channel = ctx.channels.find(c => c.publicId === channelId)
  if (channel === undefined) throw badRequest('Ese canal de venta no existe.')
  return channel
}

/** Arma la entrada del motor a partir de datos guardados (nada viene del modelo de IA). */
export function buildInput (
  ctx: PricingContext,
  product: Pick<Product, 'materials' | 'unitsPerBatch' | 'laborMinutesPerBatch' | 'wastePct' | 'packagingCost' | 'otherCosts'>,
  channel: Channel | null,
  margins: { target?: number, premium?: number } = {}
): PricingInput {
  const b = ctx.business
  return {
    materials: product.materials.map(m => ({ name: m.name, unit: m.unit, quantity: m.quantity, unitCost: m.unitCost })),
    unitsPerBatch: product.unitsPerBatch,
    laborMinutesPerBatch: product.laborMinutesPerBatch,
    hourlyRate: b.hourly_rate_clp === null ? null : toNumber(b.hourly_rate_clp),
    wastePct: product.wastePct,
    packagingPerUnit: product.packagingCost,
    otherPerUnit: product.otherCosts,
    monthlyFixedCosts: ctx.fixedCostsTotal,
    monthlyUnits: b.monthly_units_estimate === null ? null : toNumber(b.monthly_units_estimate),
    channel: channel === null ? null : { name: channel.name, commissionPct: channel.commissionPct, fixedFee: channel.fixedFee },
    targetMarginPct: margins.target ?? toNumber(b.target_margin_pct),
    premiumMarginPct: margins.premium ?? toNumber(b.premium_margin_pct),
    vatMode: b.vat_mode,
    roundPrices: b.round_prices === 1
  }
}

export interface ProductPricing {
  product: Pick<Product, 'publicId' | 'name' | 'currentPrice'>
  channel: Channel | null
  result: PricingResult
  current: PriceEvaluation | null
}

function withCurrentPrice (product: Product, input: PricingInput, result: PricingResult): ProductPricing['current'] {
  if (product.currentPrice === null) return null
  const current = evaluatePrice(input, product.currentPrice)
  if (current.profit < 0) {
    result.warnings.push({ code: 'precio_actual_con_perdida', message: `Con tu precio actual pierdes ${Math.abs(current.profit).toLocaleString('es-CL')} pesos por unidad.` })
  } else if (current.marginPct < result.prices.objetivo.requestedMarginPct) {
    result.warnings.push({ code: 'precio_actual_bajo', message: `Tu precio actual deja un margen de ${current.marginPct}%, bajo tu objetivo de ${result.prices.objetivo.requestedMarginPct}%.` })
  }
  return current
}

export const PricingLogic = {
  async calculate (businessId: number, input: z.infer<typeof calculateSchema>): Promise<ProductPricing> {
    const [ctx, product] = await Promise.all([loadContext(businessId), ProductLogic.get(businessId, input.productId)])
    const channel = pickChannel(ctx, input.channelId)
    const engineInput = buildInput(ctx, product, channel, { target: input.targetMarginPct, premium: input.premiumMarginPct })
    const result = calculatePricing(engineInput)
    return { product: { publicId: product.publicId, name: product.name, currentPrice: product.currentPrice }, channel, result, current: withCurrentPrice(product, engineInput, result) }
  },

  async preview (businessId: number, draft: z.infer<typeof previewSchema>): Promise<PricingResult> {
    const ctx = await loadContext(businessId)
    const materials = await CatalogLogic.listMaterials(businessId)
    const byId = new Map(materials.map(m => [m.publicId, m]))
    const resolved = draft.materials.map((item) => {
      const m = byId.get(item.materialId)
      if (m === undefined) throw badRequest('Uno de los materiales no existe.')
      return { materialId: m.publicId, name: m.name, unit: m.unit, quantity: item.quantity, unitCost: m.unitCost }
    })
    const channel = pickChannel(ctx, undefined)
    return calculatePricing(buildInput(ctx, {
      materials: resolved, unitsPerBatch: draft.unitsPerBatch, laborMinutesPerBatch: draft.laborMinutesPerBatch,
      wastePct: draft.wastePct, packagingCost: draft.packagingCost, otherCosts: draft.otherCosts
    }, channel))
  },

  async simulate (businessId: number, input: z.infer<typeof simulateSchema>) {
    const [ctx, product] = await Promise.all([loadContext(businessId), ProductLogic.get(businessId, input.productId)])
    return simulateDiscount(buildInput(ctx, product, pickChannel(ctx, input.channelId)), input.price, input.discountPct)
  },

  /** Guarda la foto del cálculo y, si se pide, adopta un precio como precio actual. */
  async save (businessId: number, input: z.infer<typeof saveSchema>, createdBy: 'usuario' | 'copiloto') {
    const pricing = await PricingLogic.calculate(businessId, input)
    let chosen: number | null = null
    if (input.apply !== undefined) {
      if (typeof input.apply === 'number') chosen = input.apply
      else {
        const level = pricing.result.prices[input.apply]
        if (!level.feasible) throw badRequest('Ese precio no es alcanzable con el canal elegido.')
        chosen = level.price
      }
    }
    const product = await ProductLogic.requireRow(businessId, input.productId)
    await execute(
      `INSERT INTO price_calculations (public_id, business_id, product_id, channel_name, unit_cost, chosen_price, inputs, outputs, engine_version, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [randomUUID(), businessId, product.id, pricing.channel?.name ?? null, pricing.result.unitCost, chosen,
        JSON.stringify({ productId: input.productId, channel: pricing.channel, targetMarginPct: input.targetMarginPct, premiumMarginPct: input.premiumMarginPct }),
        JSON.stringify(pricing.result), pricing.result.engineVersion, createdBy]
    )
    if (chosen !== null) await ProductLogic.setPrice(businessId, input.productId, chosen)
    return { ...pricing, chosenPrice: chosen }
  },

  async history (businessId: number, productPublicId: string) {
    const product = await ProductLogic.requireRow(businessId, productPublicId)
    const rows = await query<{ public_id: string, channel_name: string | null, unit_cost: number, chosen_price: number | null, outputs: PricingResult, created_by: string, created_at: Date }>(
      'SELECT public_id, channel_name, unit_cost, chosen_price, outputs, created_by, created_at FROM price_calculations WHERE product_id = ? ORDER BY created_at DESC LIMIT 20',
      [product.id]
    )
    return rows.map(r => ({
      publicId: r.public_id,
      channel: r.channel_name,
      unitCost: toNumber(r.unit_cost),
      chosenPrice: r.chosen_price === null ? null : toNumber(r.chosen_price),
      targetPrice: r.outputs.prices.objetivo.price,
      createdBy: r.created_by,
      createdAt: iso(r.created_at)
    }))
  },

  /**
   * Análisis de todo el catálogo (canal por defecto): lo usan la lista de productos,
   * Inicio y el mentor. Una sola pasada, siempre con el motor.
   */
  async portfolio (businessId: number) {
    const [ctx, products, calculated] = await Promise.all([
      loadContext(businessId),
      ProductLogic.list(businessId),
      query<{ product_id: string }>('SELECT DISTINCT p.public_id AS product_id FROM price_calculations c JOIN products p ON p.id = c.product_id WHERE c.business_id = ?', [businessId])
    ])
    const calculatedIds = new Set(calculated.map(c => c.product_id))
    const channel = pickChannel(ctx, undefined)
    const items = products.map((product) => {
      const engineInput = buildInput(ctx, product, channel)
      const result = calculatePricing(engineInput)
      return {
        product,
        unitCost: result.unitCost,
        minimumPrice: result.prices.minimo.price,
        suggestedPrice: result.prices.objetivo.feasible ? result.prices.objetivo.price : null,
        current: product.currentPrice === null ? null : evaluatePrice(engineInput, product.currentPrice),
        hasCalculation: calculatedIds.has(product.publicId),
        warnings: result.warnings
      }
    })
    const priced = items.filter(i => i.current !== null)
    return {
      business: ctx.business,
      channel,
      fixedCostsTotal: ctx.fixedCostsTotal,
      items,
      averageMarginPct: priced.length === 0 ? null : priced.reduce((sum, i) => sum + (i.current?.marginPct ?? 0), 0) / priced.length
    }
  }
}
