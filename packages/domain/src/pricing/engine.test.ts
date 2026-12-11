import { describe, expect, it } from 'vitest'
import { type PricingInput, calculatePricing, evaluatePrice, roundUpTo990, simulateDiscount } from './engine'

// Lote de 10 velas: 2 kg de cera a $6/g + 10 mechas a $100, 2 horas a $5.000/h,
// embalaje $200 por vela, gastos fijos $20.000/mes repartidos en 100 velas.
const base: PricingInput = {
  materials: [
    { name: 'Cera de soya', unit: 'g', quantity: 2000, unitCost: 6 },
    { name: 'Mecha', unit: 'unidad', quantity: 10, unitCost: 100 }
  ],
  unitsPerBatch: 10,
  laborMinutesPerBatch: 120,
  hourlyRate: 5000,
  wastePct: 0,
  packagingPerUnit: 200,
  otherPerUnit: 0,
  monthlyFixedCosts: 20000,
  monthlyUnits: 100,
  channel: null,
  targetMarginPct: 40,
  premiumMarginPct: 55,
  vatMode: 'sin_iva',
  roundPrices: true
}

describe('costo unitario', () => {
  it('suma materiales, mano de obra, embalaje y gastos fijos por unidad', () => {
    const result = calculatePricing(base)
    expect(result.breakdown).toEqual({ materials: 1300, labor: 1000, packaging: 200, other: 0, fixed: 200 })
    expect(result.unitCost).toBe(2700)
    expect(result.batchCost).toBe(27000)
    expect(result.warnings).toEqual([])
  })

  it('aplica la merma solo sobre los materiales', () => {
    expect(calculatePricing({ ...base, wastePct: 10 }).breakdown.materials).toBe(1430)
  })

  it('avisa cuando falta el valor de la hora o las unidades del mes', () => {
    const result = calculatePricing({ ...base, hourlyRate: null, monthlyUnits: null })
    expect(result.breakdown.labor).toBe(0)
    expect(result.breakdown.fixed).toBe(0)
    expect(result.warnings.map(w => w.code)).toEqual(['sin_valor_hora', 'sin_unidades_mes'])
  })
})

describe('precios', () => {
  it('sin IVA ni canal: mínimo = costo; objetivo al 40% redondeado a 990', () => {
    const { prices } = calculatePricing(base)
    expect(prices.minimo).toMatchObject({ price: 2700, profit: 0, marginPct: 0 })
    // 2.700 / 0,6 = 4.500 → 4.990
    expect(prices.objetivo).toMatchObject({ price: 4990, profit: 2290, marginPct: 45.9, feasible: true })
    // 2.700 / 0,45 = 6.000 → 6.990
    expect(prices.premium.price).toBe(6990)
    expect(prices.objetivo.markupPct).toBe(84.8)
  })

  it('con IVA el precio sube y la ganancia se mide sobre el neto', () => {
    const { prices } = calculatePricing({ ...base, vatMode: 'con_iva' })
    // 2.700 / (1/1,19 − 0,4) = 6.131,6 → 6.990
    expect(prices.objetivo.price).toBe(6990)
    expect(prices.objetivo.vat).toBe(1116)
    expect(prices.objetivo.profit).toBe(3174)
  })

  it('con comisión del canal el mínimo cubre comisión y cargo fijo', () => {
    const { prices } = calculatePricing({ ...base, channel: { name: 'Marketplace', commissionPct: 10, fixedFee: 300 } })
    // (2.700 + 300) / 0,9 = 3.333,3 → 3.340
    expect(prices.minimo.price).toBe(3340)
    expect(prices.minimo.profit).toBeGreaterThanOrEqual(0)
    expect(prices.minimo.channelFee).toBe(634)
  })

  it('marca como imposible un margen que la comisión no permite', () => {
    const result = calculatePricing({ ...base, channel: { name: 'Caro', commissionPct: 50, fixedFee: 0 }, premiumMarginPct: 60 })
    expect(result.prices.premium.feasible).toBe(false)
    expect(result.warnings.map(w => w.code)).toContain('margen_imposible')
  })

  it('sin redondeo comercial sube al múltiplo de 10', () => {
    expect(calculatePricing({ ...base, roundPrices: false }).prices.objetivo.price).toBe(4500)
  })
})

describe('utilidades', () => {
  it('redondea a 990 siempre hacia arriba', () => {
    expect(roundUpTo990(3833)).toBe(3990)
    expect(roundUpTo990(3990)).toBe(3990)
    expect(roundUpTo990(3991)).toBe(4990)
    expect(roundUpTo990(455)).toBe(460)
  })

  it('evalúa un precio actual con pérdida', () => {
    expect(evaluatePrice(base, 2500)).toMatchObject({ profit: -200, marginPct: -8 })
  })

  it('simula un descuento y cuánto más hay que vender', () => {
    const sim = simulateDiscount(base, 4990, 20)
    expect(sim.discounted.price).toBe(3992)
    expect(sim.discounted.profit).toBe(1292)
    // 2.290 / 1.292 − 1 = 77,2 %
    expect(sim.extraSalesNeededPct).toBe(77.2)
  })
})
