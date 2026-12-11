// Motor de costos y precios. Funciones puras y determinísticas:
// la IA nunca calcula cifras; siempre llama a este motor.
//
// Definiciones:
//   costo unitario  = materiales (con merma) + mano de obra + embalaje + otros + gastos fijos prorrateados
//   ingreso neto    = precio / 1,19 si el negocio emite con IVA (si no, = precio)
//   ganancia        = ingreso neto − comisión del canal (% del precio + cargo fijo) − costo unitario
//   margen          = ganancia / precio          (sobre el precio de venta)
//   recargo         = ganancia / costo unitario  (sobre el costo)
//   precio para margen m:  P = (costo + cargo fijo) / (1/IVA − comisión − m)

export const ENGINE_VERSION = 'v1'
export const VAT_RATE = 0.19

export interface PricingInput {
  materials: Array<{ name: string, unit?: string, quantity: number, unitCost: number }>
  unitsPerBatch: number
  laborMinutesPerBatch: number
  hourlyRate: number | null
  wastePct: number
  packagingPerUnit: number
  otherPerUnit: number
  monthlyFixedCosts: number
  monthlyUnits: number | null
  channel: { name: string, commissionPct: number, fixedFee: number } | null
  targetMarginPct: number
  premiumMarginPct: number
  vatMode: 'sin_iva' | 'con_iva'
  roundPrices: boolean
}

export type PriceKey = 'minimo' | 'objetivo' | 'premium'

export interface PriceEvaluation {
  price: number
  netRevenue: number
  vat: number
  channelFee: number
  profit: number
  marginPct: number
  markupPct: number | null
}

export interface PriceLevel extends PriceEvaluation {
  key: PriceKey
  requestedMarginPct: number
  feasible: boolean
}

export interface PricingWarning {
  code: 'sin_materiales' | 'sin_valor_hora' | 'sin_tiempo' | 'sin_unidades_mes' | 'margen_imposible' | 'precio_actual_bajo' | 'precio_actual_con_perdida'
  message: string
}

export interface PricingResult {
  engineVersion: string
  materialsDetail: Array<{ name: string, unit?: string, quantity: number, unitCost: number, total: number }>
  breakdown: { materials: number, labor: number, packaging: number, other: number, fixed: number }
  unitCost: number
  batchCost: number
  prices: Record<PriceKey, PriceLevel>
  warnings: PricingWarning[]
}

const round = (value: number): number => Math.round(value)
const round1 = (value: number): number => Math.round(value * 10) / 10
const ceilTo = (value: number, step: number): number => Math.ceil(value / step) * step

/** Redondea hacia arriba al próximo precio terminado en 990 (ej: 3.833 → 3.990). */
export function roundUpTo990 (value: number): number {
  if (value <= 990) return ceilTo(value, 10)
  return Math.ceil((value + 10) / 1000) * 1000 - 10
}

function vatFactor (input: Pick<PricingInput, 'vatMode'>): number {
  return input.vatMode === 'con_iva' ? 1 + VAT_RATE : 1
}

function exactUnitCost (input: PricingInput) {
  const units = input.unitsPerBatch > 0 ? input.unitsPerBatch : 1
  const materialsBatch = input.materials.reduce((sum, m) => sum + m.quantity * m.unitCost, 0)
  const materials = (materialsBatch * (1 + input.wastePct / 100)) / units
  const labor = input.hourlyRate !== null && input.hourlyRate > 0 ? ((input.laborMinutesPerBatch / 60) * input.hourlyRate) / units : 0
  const fixed = input.monthlyUnits !== null && input.monthlyUnits > 0 ? input.monthlyFixedCosts / input.monthlyUnits : 0
  const total = materials + labor + input.packagingPerUnit + input.otherPerUnit + fixed
  return { units, materials, labor, fixed, total }
}

/** Evalúa un precio concreto: cuánto queda de verdad después de IVA, comisión y costos. */
export function evaluatePrice (input: PricingInput, price: number): PriceEvaluation {
  const cost = exactUnitCost(input).total
  const netRevenue = price / vatFactor(input)
  const channelFee = input.channel === null ? 0 : (input.channel.commissionPct / 100) * price + input.channel.fixedFee
  const profit = netRevenue - channelFee - cost
  return {
    price,
    netRevenue: round(netRevenue),
    vat: round(price - netRevenue),
    channelFee: round(channelFee),
    profit: round(profit),
    marginPct: price > 0 ? round1((profit / price) * 100) : 0,
    markupPct: cost > 0 ? round1((profit / cost) * 100) : null
  }
}

function priceForMargin (input: PricingInput, key: PriceKey, marginPct: number): PriceLevel {
  const cost = exactUnitCost(input).total
  const commission = input.channel === null ? 0 : input.channel.commissionPct / 100
  const fixedFee = input.channel === null ? 0 : input.channel.fixedFee
  const denominator = 1 / vatFactor(input) - commission - marginPct / 100
  if (denominator <= 0) {
    return { key, requestedMarginPct: marginPct, feasible: false, price: 0, netRevenue: 0, vat: 0, channelFee: 0, profit: 0, marginPct: 0, markupPct: null }
  }
  const raw = (cost + fixedFee) / denominator
  // El mínimo no se infla con el redondeo comercial; los demás sí (siempre hacia arriba).
  const price = key === 'minimo' || !input.roundPrices ? ceilTo(raw, 10) : roundUpTo990(raw)
  return { key, requestedMarginPct: marginPct, feasible: true, ...evaluatePrice(input, price) }
}

export function calculatePricing (input: PricingInput): PricingResult {
  const exact = exactUnitCost(input)
  const warnings: PricingWarning[] = []

  if (input.materials.length === 0) warnings.push({ code: 'sin_materiales', message: 'No registraste materiales: el costo puede estar incompleto.' })
  if (input.laborMinutesPerBatch === 0) {
    warnings.push({ code: 'sin_tiempo', message: 'No indicaste cuánto tiempo te toma hacerlo: tu trabajo no está incluido.' })
  } else if (input.hourlyRate === null || input.hourlyRate <= 0) {
    warnings.push({ code: 'sin_valor_hora', message: 'No has definido cuánto vale tu hora: tu trabajo no está incluido en el costo.' })
  }
  if (input.monthlyFixedCosts > 0 && (input.monthlyUnits === null || input.monthlyUnits <= 0)) {
    warnings.push({ code: 'sin_unidades_mes', message: 'Tienes gastos fijos, pero no indicaste cuántas unidades vendes al mes: no se repartieron en el costo.' })
  }

  const prices = {
    minimo: priceForMargin(input, 'minimo', 0),
    objetivo: priceForMargin(input, 'objetivo', input.targetMarginPct),
    premium: priceForMargin(input, 'premium', input.premiumMarginPct)
  }
  if (!prices.objetivo.feasible || !prices.premium.feasible) {
    warnings.push({ code: 'margen_imposible', message: 'Con la comisión del canal y el IVA no es posible llegar a ese margen. Baja el margen o usa otro canal.' })
  }

  return {
    engineVersion: ENGINE_VERSION,
    materialsDetail: input.materials.map(m => ({ ...m, total: round(m.quantity * m.unitCost) })),
    breakdown: {
      materials: round(exact.materials),
      labor: round(exact.labor),
      packaging: round(input.packagingPerUnit),
      other: round(input.otherPerUnit),
      fixed: round(exact.fixed)
    },
    unitCost: round(exact.total),
    batchCost: round(exact.total * exact.units),
    prices,
    warnings
  }
}

export interface DiscountSimulation {
  original: PriceEvaluation
  discounted: PriceEvaluation
  discountPct: number
  /** Cuánto más hay que vender para ganar lo mismo que sin descuento (null si con descuento se pierde). */
  extraSalesNeededPct: number | null
}

export function simulateDiscount (input: PricingInput, price: number, discountPct: number): DiscountSimulation {
  const original = evaluatePrice(input, price)
  const discounted = evaluatePrice(input, round(price * (1 - discountPct / 100)))
  const extra = discounted.profit > 0 && original.profit > 0 ? round1((original.profit / discounted.profit - 1) * 100) : null
  return { original, discounted, discountPct, extraSalesNeededPct: extra }
}
