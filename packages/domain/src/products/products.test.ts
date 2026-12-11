import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closePool, parseInput } from '@copiloto/backend-shared'
import { runMigrations } from '../../../../db/scripts/lib'
import { BusinessLogic, onboardingSchema } from '../business/BusinessLogic'
import { BusinessDL } from '../business/BusinessDL'
import { CatalogLogic } from '../catalog/CatalogLogic'
import { PricingLogic } from '../pricing/PricingLogic'
import { createTestUser } from '../testing'
import { ProductLogic, productSchema } from './ProductLogic'

async function setup () {
  const user = await createTestUser('p')
  await BusinessLogic.completeOnboarding(user.id, parseInput(onboardingSchema, { path: 'B', businessName: 'Velas Luna', category: 'Velas', whatYouSell: 'Velas de soya' }))
  const business = await BusinessLogic.requireCurrent(user.id)
  await BusinessDL.update(business.id, { hourlyRateClp: 5000, monthlyUnitsEstimate: 100 })
  return { user, businessId: business.id }
}

const PNG_1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII='

beforeAll(async () => { process.env.STORAGE_DIR = '/tmp/copiloto-test-storage'; await runMigrations({ reset: true, log: () => {} }) })
afterAll(async () => { await closePool() })

describe('productos y precios', () => {
  it('calcula con datos guardados, guarda el cálculo y adopta el precio', async () => {
    const { user, businessId } = await setup()
    const cera = await CatalogLogic.createMaterial(businessId, { name: 'Cera de soya', unit: 'g', purchaseQty: 1000, purchaseCost: 6000 })
    const mecha = await CatalogLogic.createMaterial(businessId, { name: 'Mecha', unit: 'unidad', purchaseQty: 100, purchaseCost: 10000 })
    await CatalogLogic.replaceFixedCosts(businessId, { items: [{ name: 'Arriendo taller', monthlyAmount: 20000 }] })

    const product = await ProductLogic.create(user.id, businessId, parseInput(productSchema, {
      name: 'Vela 180 g', unitsPerBatch: 10, laborMinutesPerBatch: 120, packagingCost: 200, currentPrice: 2500
    }))
    await ProductLogic.setMaterials(businessId, product.publicId, [{ materialId: cera.publicId, quantity: 2000 }, { materialId: mecha.publicId, quantity: 10 }])

    const pricing = await PricingLogic.calculate(businessId, { productId: product.publicId })
    expect(pricing.result.unitCost).toBe(2700)
    expect(pricing.result.prices.objetivo.price).toBe(4990)
    expect(pricing.current?.profit).toBe(-200)
    expect(pricing.result.warnings.map(w => w.code)).toContain('precio_actual_con_perdida')

    const saved = await PricingLogic.save(businessId, { productId: product.publicId, apply: 'objetivo' }, 'usuario')
    expect(saved.chosenPrice).toBe(4990)
    expect((await ProductLogic.get(businessId, product.publicId)).currentPrice).toBe(4990)
    expect(await PricingLogic.history(businessId, product.publicId)).toHaveLength(1)

    // Sube la cera: el costo se actualiza y queda historial del precio anterior.
    const updated = await CatalogLogic.updateMaterial(businessId, cera.publicId, { name: 'Cera de soya', unit: 'g', purchaseQty: 1000, purchaseCost: 7500 })
    expect(updated.previousUnitCost).toBe(6)
    expect((await PricingLogic.calculate(businessId, { productId: product.publicId })).result.unitCost).toBe(3000)
  })

  it('usa el canal por defecto y permite calcular sin canal', async () => {
    const { user, businessId } = await setup()
    const product = await ProductLogic.create(user.id, businessId, parseInput(productSchema, { name: 'Servicio', otherCosts: 1000 }))
    const [channel] = await CatalogLogic.replaceChannels(businessId, { items: [{ name: 'Marketplace', commissionPct: 10, fixedFee: 0, isDefault: true }] })
    expect((await PricingLogic.calculate(businessId, { productId: product.publicId })).channel?.publicId).toBe(channel.publicId)
    expect((await PricingLogic.calculate(businessId, { productId: product.publicId, channelId: 'ninguno' })).channel).toBeNull()
  })

  it('respeta el límite de productos del plan Gratis', async () => {
    const { user, businessId } = await setup()
    for (let i = 0; i < 3; i++) await ProductLogic.create(user.id, businessId, parseInput(productSchema, { name: `Producto ${i}` }))
    await expect(ProductLogic.create(user.id, businessId, parseInput(productSchema, { name: 'Cuarto' }))).rejects.toMatchObject({ status: 402, code: 'limite_plan' })
  })

  it('no acepta materiales ni productos de otro negocio', async () => {
    const a = await setup()
    const b = await setup()
    const ajeno = await CatalogLogic.createMaterial(b.businessId, { name: 'Ajeno', unit: 'g', purchaseQty: 1, purchaseCost: 1 })
    const propio = await ProductLogic.create(a.user.id, a.businessId, parseInput(productSchema, { name: 'Propio' }))
    await expect(ProductLogic.setMaterials(a.businessId, propio.publicId, [{ materialId: ajeno.publicId, quantity: 1 }])).rejects.toMatchObject({ status: 400 })
    await expect(ProductLogic.get(b.businessId, propio.publicId)).rejects.toMatchObject({ status: 404 })
  })

  it('no permite borrar un material en uso', async () => {
    const { user, businessId } = await setup()
    const m = await CatalogLogic.createMaterial(businessId, { name: 'Harina', unit: 'kg', purchaseQty: 1, purchaseCost: 1200 })
    const p = await ProductLogic.create(user.id, businessId, parseInput(productSchema, { name: 'Queque' }))
    await ProductLogic.setMaterials(businessId, p.publicId, [{ materialId: m.publicId, quantity: 0.5 }])
    await expect(CatalogLogic.removeMaterial(businessId, m.publicId)).rejects.toMatchObject({ status: 409 })
  })

  it('guarda la foto validando que sea una imagen real', async () => {
    const { user, businessId } = await setup()
    const p = await ProductLogic.create(user.id, businessId, parseInput(productSchema, { name: 'Con foto' }))
    const withImage = await ProductLogic.setImage(businessId, p.publicId, PNG_1x1)
    expect(withImage.imageUrl).toMatch(/\/image\?v=/)
    expect((await ProductLogic.getImage(businessId, p.publicId)).mime).toBe('image/png')
    await expect(ProductLogic.setImage(businessId, p.publicId, 'data:image/png;base64,' + Buffer.from('<script>').toString('base64'))).rejects.toMatchObject({ status: 400 })
  })
})
