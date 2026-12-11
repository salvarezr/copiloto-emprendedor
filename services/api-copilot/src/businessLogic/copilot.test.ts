import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closePool, execute, parseInput, queryOne } from '@copiloto/backend-shared'
import { BusinessDL, BusinessLogic, CatalogLogic, MemoryLogic, PlanLogic, ProductLogic, onboardingSchema, productSchema } from '@copiloto/domain'
import { createTestUser } from '@copiloto/domain/src/testing'
import { runMigrations } from '../../../../db/scripts/lib'
import { AIConversationService } from './AIConversationService'
import { AIUsageService } from './AIUsageService'
import { BusinessCopilotService } from './BusinessCopilotService'
import { PendingActionService } from './PendingActionService'
import { ResearchService, computeStats } from './ResearchService'

async function seller () {
  const user = await createTestUser('cop')
  await BusinessLogic.completeOnboarding(user.id, parseInput(onboardingSchema, { path: 'B', businessName: 'Velas Luna', category: 'Velas', whatYouSell: 'Velas de soya', comuna: 'Ñuñoa' }))
  const business = await BusinessLogic.requireCurrent(user.id)
  await BusinessDL.update(business.id, { hourlyRateClp: 5000, monthlyUnitsEstimate: 100 })
  const cera = await CatalogLogic.createMaterial(business.id, { name: 'Cera de soya', unit: 'g', purchaseQty: 1000, purchaseCost: 6000 })
  const mecha = await CatalogLogic.createMaterial(business.id, { name: 'Mecha', unit: 'unidad', purchaseQty: 100, purchaseCost: 10000 })
  await CatalogLogic.replaceFixedCosts(business.id, { items: [{ name: 'Arriendo', monthlyAmount: 20000 }] })
  const vela = await ProductLogic.create(user.id, business.id, parseInput(productSchema, { name: 'Vela de soya 180 g', unitsPerBatch: 10, laborMinutesPerBatch: 120, packagingCost: 200, currentPrice: 2500 }))
  await ProductLogic.setMaterials(business.id, vela.publicId, [{ materialId: cera.publicId, quantity: 2000 }, { materialId: mecha.publicId, quantity: 10 }])
  const conversation = await AIConversationService.create(business.id, user.id)
  const say = async (text: string, screen?: { productId?: string }) => await BusinessCopilotService.sendMessage(user.id, conversation.public_id, { text, screen })
  return { user, business, vela, conversation, say }
}

beforeAll(async () => { await runMigrations({ reset: true, log: () => {} }) })
afterAll(async () => { await closePool() })

describe('copiloto (modo mock)', () => {
  it('responde con cifras del motor de precios, nunca inventadas', async () => {
    const { say } = await seller()
    const res = await say('¿A cuánto debería vender la vela?')
    const block = res.assistantMessage.blocks.find(b => b.type === 'price') as { data: { unitCost: number, prices: { objetivo: { price: number } } } }
    expect(block.data.unitCost).toBe(2700)
    expect(block.data.prices.objetivo.price).toBe(4990)
    expect(res.assistantMessage.content).toContain('$2.700')
    expect(res.assistantMessage.content).toContain('$4.990')
    expect(res.assistantMessage.content).toContain('perdiendo $200')
  })

  it('cambiar el precio queda pendiente hasta que el usuario confirma', async () => {
    const { user, business, vela, say } = await seller()
    const res = await say('Usa el precio sugerido para la vela')
    const action = res.assistantMessage.blocks.find(b => b.type === 'action') as { actionId: string }
    expect((await ProductLogic.get(business.id, vela.publicId)).currentPrice).toBe(2500)
    await PendingActionService.accept(user.id, business.id, action.actionId)
    expect((await ProductLogic.get(business.id, vela.publicId)).currentPrice).toBe(4990)
    await expect(PendingActionService.accept(user.id, business.id, action.actionId)).rejects.toMatchObject({ status: 409 })
  })

  it('crea productos solo al confirmar', async () => {
    const { user, business, say } = await seller()
    const res = await say('Agregar producto: Jabón de avena')
    const action = res.assistantMessage.blocks.find(b => b.type === 'action') as { actionId: string }
    expect((await ProductLogic.list(business.id)).some(p => p.name === 'Jabón de avena')).toBe(false)
    await PendingActionService.accept(user.id, business.id, action.actionId)
    expect((await ProductLogic.list(business.id)).some(p => p.name === 'Jabón de avena')).toBe(true)
  })

  it('genera contenido comercial con datos guardados y usa el producto de la pantalla', async () => {
    const { vela, say } = await seller()
    const res = await say('Escríbeme un post para Instagram', { productId: vela.publicId })
    const block = res.assistantMessage.blocks.find(b => b.type === 'content') as { data: { body: string } }
    expect(block.data.body).toContain('Vela de soya 180 g')
    expect(block.data.body).toContain('$2.500')
  })

  it('el mentor detecta que se vende con pérdida', async () => {
    const { say } = await seller()
    const res = await say('¿Cómo voy con mi negocio?')
    expect(res.assistantMessage.content).toContain('estás perdiendo plata')
  })

  it('lo que deduce queda inferido y, si se rechaza, se borra', async () => {
    const { user, business, say } = await seller()
    const res = await say('Recuerda que mis clientes son mamás jóvenes de Ñuñoa')
    const action = res.assistantMessage.blocks.find(b => b.type === 'action') as { actionId: string }
    const inferred = (await MemoryLogic.list(business.id)).find(f => f.value.includes('mamás jóvenes'))
    expect(inferred?.status).toBe('inferido')
    await PendingActionService.reject(user.id, business.id, action.actionId)
    expect((await MemoryLogic.list(business.id)).some(f => f.value.includes('mamás jóvenes'))).toBe(false)
  })

  it('propone ideas para quien quiere comenzar, con supuestos explícitos', async () => {
    const user = await createTestUser('idea')
    await BusinessLogic.completeOnboarding(user.id, parseInput(onboardingSchema, { path: 'A', skills: ['Hacer velas'], weeklyHours: 10, budgetClp: 100000, sellPreference: 'ambos' }))
    const business = await BusinessLogic.requireCurrent(user.id)
    const conversation = await AIConversationService.create(business.id, user.id)
    const res = await BusinessCopilotService.sendMessage(user.id, conversation.public_id, { text: '¿Qué podría vender?' })
    const ideas = (res.assistantMessage.blocks.find(b => b.type === 'ideas') as { data: { ideas: Array<{ title: string, assumptions: string[], priceReference: string }> } }).data.ideas
    expect(ideas[0].title).toContain('Velas')
    expect(ideas[0].assumptions.length).toBeGreaterThan(0)
    expect(ideas[0].priceReference).toContain('Por investigar')
  })

  it('registra consumo simulado con costo estimado y respeta los créditos del plan', async () => {
    const { user, say } = await seller()
    await say('Hola')
    const row = await queryOne<{ simulated: number, cost_usd_micros: number, provider: string }>('SELECT simulated, cost_usd_micros, provider FROM ai_usage WHERE user_id = ? ORDER BY id DESC LIMIT 1', [user.id])
    expect(row).toMatchObject({ simulated: 1, provider: 'mock' })
    expect(Number(row?.cost_usd_micros)).toBeGreaterThan(0)

    const plan = await PlanLogic.getEffectivePlan(user.id)
    await execute("INSERT INTO ai_usage (user_id, operation, tier, provider, model, credits, created_at) VALUES (?, 'chat', 'economico', 'mock', 'mock', ?, NOW(3) - INTERVAL 2 DAY)", [user.id, plan.limits.ai_credits_month])
    await expect(say('Hola de nuevo')).rejects.toMatchObject({ status: 402, code: 'sin_creditos' })
    expect((await AIUsageService.summary(user.id, plan)).credits.used).toBeGreaterThanOrEqual(plan.limits.ai_credits_month)
  })

  it('exige correo verificado y aísla las conversaciones entre usuarios', async () => {
    const { conversation } = await seller()
    const intruso = await createTestUser('intruso')
    await BusinessLogic.completeOnboarding(intruso.id, parseInput(onboardingSchema, { path: 'B', businessName: 'Otro', category: 'Ropa', whatYouSell: 'Poleras estampadas' }))
    await expect(BusinessCopilotService.sendMessage(intruso.id, conversation.public_id, { text: 'hola' })).rejects.toMatchObject({ status: 404 })
    await execute('UPDATE users SET email_verified_at = NULL WHERE id = ?', [intruso.id])
    await expect(BusinessCopilotService.sendMessage(intruso.id, conversation.public_id, { text: 'hola' })).rejects.toMatchObject({ code: 'correo_no_verificado' })
  })
})

describe('investigación de mercado', () => {
  it('calcula estadísticas solo con comparables y separa publicado de vendido', () => {
    const stats = computeStats([
      { price: 4000, priceType: 'publicado', isComparable: true },
      { price: 6000, priceType: 'publicado', isComparable: true },
      { price: 5000, priceType: 'publicado', isComparable: true },
      { price: 99000, priceType: 'publicado', isComparable: false },
      { price: 4500, priceType: 'vendido', isComparable: true }
    ])
    expect(stats.published).toEqual({ count: 3, min: 4000, max: 6000, mean: 5000, median: 5000 })
    expect(stats.sold?.count).toBe(1)
    expect(stats.excluded).toBe(1)
  })

  it('pide motivo al excluir y bloquea la búsqueda automática en plan Gratis', async () => {
    const { user, business, vela } = await seller()
    const id = await ResearchService.forProduct(business.id, vela.publicId, vela.name)
    await ResearchService.addRef(business.id, id, { title: 'Vela soya 180 g Tienda X', price: 4990, priceType: 'publicado', sourceName: 'Instagram', isComparable: true })
    await expect(ResearchService.addRef(business.id, id, { title: 'Set 3 velas', price: 9990, priceType: 'publicado', sourceName: 'Feria', isComparable: false })).rejects.toMatchObject({ status: 400 })
    const research = await ResearchService.get(business.id, id)
    expect(research.stats.published?.median).toBe(4990)
    expect(research.product?.currentPrice).toBe(2500)
    await expect(ResearchService.search(user.id, await PlanLogic.getEffectivePlan(user.id), business.id, id)).rejects.toMatchObject({ code: 'requiere_plan' })
  })
})
