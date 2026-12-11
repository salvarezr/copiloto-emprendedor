import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AppError, closePool, parseInput } from '@copiloto/backend-shared'
import { runMigrations } from '../../../../db/scripts/lib'
import { MemoryLogic } from '../memory/MemoryLogic'
import { createTestUser } from '../testing'
import { BusinessLogic, onboardingSchema, toPublicBusiness } from './BusinessLogic'

beforeAll(async () => { await runMigrations({ reset: true, log: () => {} }) })
afterAll(async () => { await closePool() })

describe('onboarding', () => {
  it('camino A: crea negocio en etapa idea y la memoria confirmada', async () => {
    const user = await createTestUser('a')
    const input = parseInput(onboardingSchema, {
      path: 'A', skills: ['Hacer velas', 'Repostería'], interests: ['Lo artesanal'], weeklyHours: 10, budgetClp: 100000,
      sellPreference: 'ambos', comuna: 'Ñuñoa', region: 'Metropolitana'
    })
    const business = toPublicBusiness(await BusinessLogic.completeOnboarding(user.id, input))
    expect(business).toMatchObject({ stage: 'idea', onboardingPath: 'A', name: 'Mi emprendimiento', weeklyHours: 10, budgetClp: 100000 })

    const facts = await MemoryLogic.list((await BusinessLogic.requireCurrent(user.id)).id)
    expect(facts.find(f => f.key === 'habilidades')?.value).toBe('Hacer velas, Repostería')
    expect(facts.find(f => f.key === 'presupuesto_inicial')?.value).toBe('$100.000')
    expect(facts.every(f => f.status === 'confirmado')).toBe(true)
    expect(facts.some(f => f.key === 'recursos')).toBe(false) // vacío → no se guarda
  })

  it('camino B: crea negocio activo y no permite repetir el onboarding', async () => {
    const user = await createTestUser('b')
    const input = parseInput(onboardingSchema, {
      path: 'B', businessName: 'Dulce Rosa', category: 'Repostería', whatYouSell: 'Tortas y queques por encargo',
      channels: ['Instagram', 'WhatsApp'], monthlyUnits: 40
    })
    await BusinessLogic.completeOnboarding(user.id, input)
    const business = toPublicBusiness(await BusinessLogic.requireCurrent(user.id))
    expect(business).toMatchObject({ name: 'Dulce Rosa', stage: 'activo', monthlyUnitsEstimate: 40, targetMarginPct: 40 })
    await expect(BusinessLogic.completeOnboarding(user.id, input)).rejects.toMatchObject({ status: 409 })
  })

  it('valida las respuestas en español', () => {
    expect(() => parseInput(onboardingSchema, { path: 'A', skills: [], weeklyHours: 0, budgetClp: -1, sellPreference: 'online' }))
      .toThrow(AppError)
  })

  it('sin onboarding, lo que depende del negocio responde 404 sin_emprendimiento', async () => {
    const user = await createTestUser('c')
    await expect(BusinessLogic.requireCurrent(user.id)).rejects.toMatchObject({ code: 'sin_emprendimiento' })
  })
})

describe('memoria', () => {
  it('lo inferido por el copiloto no pisa un dato confirmado, y confirmar lo cambia de estado', async () => {
    const user = await createTestUser('m')
    await BusinessLogic.completeOnboarding(user.id, parseInput(onboardingSchema, {
      path: 'B', businessName: 'Taller Luis', category: 'Muebles', whatYouSell: 'Muebles de pino a medida'
    }))
    const business = await BusinessLogic.requireCurrent(user.id)

    await MemoryLogic.propose(business.id, { topic: 'perfil', key: 'rubro', label: 'Rubro', value: 'Decoración', status: 'inferido', source: 'copiloto' })
    let facts = await MemoryLogic.list(business.id)
    expect(facts.find(f => f.key === 'rubro')).toMatchObject({ value: 'Muebles', status: 'confirmado' })

    await MemoryLogic.propose(business.id, { topic: 'cliente', key: 'cliente_objetivo', label: 'Cliente', value: 'Familias jóvenes', status: 'supuesto', source: 'copiloto' })
    const assumed = (await MemoryLogic.list(business.id)).find(f => f.key === 'cliente_objetivo')
    expect(assumed?.status).toBe('supuesto')

    const confirmed = await MemoryLogic.update(business.id, assumed!.publicId, { confirm: true })
    expect(confirmed).toMatchObject({ status: 'confirmado', source: 'usuario' })

    const created = await MemoryLogic.create(business.id, { topic: 'objetivo', label: 'Meta', value: 'Vender 20 muebles al mes' })
    await MemoryLogic.remove(business.id, created.publicId)
    facts = await MemoryLogic.list(business.id)
    expect(facts.some(f => f.publicId === created.publicId)).toBe(false)
  })

  it('no permite tocar datos de otro negocio', async () => {
    const owner = await createTestUser('o')
    const other = await createTestUser('x')
    for (const u of [owner, other]) {
      await BusinessLogic.completeOnboarding(u.id, parseInput(onboardingSchema, { path: 'B', businessName: 'Negocio', category: 'Ropa', whatYouSell: 'Poleras estampadas' }))
    }
    const ownerBusiness = await BusinessLogic.requireCurrent(owner.id)
    const otherBusiness = await BusinessLogic.requireCurrent(other.id)
    const fact = (await MemoryLogic.list(ownerBusiness.id))[0]
    await expect(MemoryLogic.update(otherBusiness.id, fact.publicId, { value: 'hackeado' })).rejects.toMatchObject({ status: 404 })
  })
})
