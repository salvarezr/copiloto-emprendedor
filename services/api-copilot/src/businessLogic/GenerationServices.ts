import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { AppError, execute, notFound, query } from '@copiloto/backend-shared'
import { type BusinessRow, type EffectivePlan, MemoryDL, MemoryLogic, PricingLogic, iso } from '@copiloto/domain'
import { AIModelRouter } from '../ai/AIModelRouter'
import { getAIProvider } from '../ai/AIProvider'
import type { ContentData, ContentType, Tone } from '../ai/providers/mock/contentTemplates'
import { AIUsageService } from './AIUsageService'

export interface GenerationContext {
  userId: number
  business: BusinessRow
  plan: EffectivePlan
  conversationId?: number | null
}

// ---------------- Ideas de negocio ----------------

const ideaSchema = z.object({
  title: z.string().min(2).max(160),
  what: z.string().max(600),
  who: z.string().max(600),
  need: z.string().max(600),
  investmentLevel: z.enum(['baja', 'media', 'alta']),
  investmentNote: z.string().max(600),
  competition: z.string().max(600),
  differentiation: z.string().max(600),
  priceReference: z.string().max(600),
  validation: z.array(z.string().max(300)).min(1).max(6),
  assumptions: z.array(z.string().max(300)).max(6)
})

const IDEAS_PROMPT = `Propón entre 3 y 4 ideas de negocio realistas para esta persona, en JSON {"ideas":[...]} con los campos:
title, what, who, need, investmentLevel (baja|media|alta), investmentNote, competition, differentiation, priceReference, validation (pasos baratos para validar), assumptions.
No inventes demanda, precios ni cifras de mercado: lo que no esté comprobado va en assumptions o como "por investigar".`

interface IdeaRow {
  public_id: string, title: string, what: string, who: string, need: string, investment_level: string, investment_note: string,
  competition: string, differentiation: string, price_reference: string, validation_plan: string[], assumptions: string[], status: string, created_at: Date
}

const toIdea = (r: IdeaRow) => ({
  publicId: r.public_id, title: r.title, what: r.what, who: r.who, need: r.need, investmentLevel: r.investment_level, investmentNote: r.investment_note,
  competition: r.competition, differentiation: r.differentiation, priceReference: r.price_reference, validation: r.validation_plan, assumptions: r.assumptions,
  status: r.status as 'sugerida' | 'me_interesa' | 'validando' | 'descartada', createdAt: iso(r.created_at)
})
export type Idea = ReturnType<typeof toIdea>

export const IdeasService = {
  async list (businessId: number): Promise<Idea[]> {
    return (await query<IdeaRow>("SELECT * FROM business_ideas WHERE business_id = ? ORDER BY FIELD(status, 'me_interesa', 'validando', 'sugerida', 'descartada'), created_at DESC", [businessId])).map(toIdea)
  },

  async generate (ctx: GenerationContext): Promise<Idea[]> {
    const route = AIModelRouter.route('ideas', ctx.plan.features)
    await AIUsageService.assertCanSpend(ctx.userId, ctx.plan, route.credits)
    const facts = await MemoryLogic.list(ctx.business.id)
    const factValue = (key: string) => facts.find(f => f.key === key)?.value ?? ''
    const skills = factValue('habilidades').split(',').map(s => s.trim()).filter(Boolean)
    const profile = facts.filter(f => f.status === 'confirmado').map(f => `- ${f.label}: ${f.value}`).join('\n')

    const provider = getAIProvider()
    const response = await provider.complete({
      operation: 'ideas', model: route.model, system: IDEAS_PROMPT, maxTokens: route.maxTokens,
      messages: [{ role: 'user', content: `Perfil confirmado:\n${profile}` }],
      metadata: { task: 'ideas', skills: skills.length > 0 ? skills : [ctx.business.category ?? ''], budgetClp: ctx.business.budget_clp === null ? null : Number(ctx.business.budget_clp) }
    })
    await AIUsageService.record({ userId: ctx.userId, businessId: ctx.business.id, conversationId: ctx.conversationId ?? null, operation: 'ideas', tier: route.tier, provider: provider.name, model: route.model, usage: response.usage, credits: route.credits, simulated: response.simulated })

    let parsed: z.infer<typeof ideaSchema>[]
    try {
      parsed = z.object({ ideas: z.array(ideaSchema).min(1).max(6) }).parse(JSON.parse(response.text)).ideas
    } catch {
      throw new AppError(502, 'ia_respuesta_invalida', 'No pude preparar las ideas esta vez. Inténtalo de nuevo.')
    }
    const ids: string[] = []
    for (const idea of parsed) {
      const publicId = randomUUID()
      ids.push(publicId)
      await execute(
        `INSERT INTO business_ideas (public_id, business_id, title, what, who, need, investment_level, investment_note, competition, differentiation, price_reference, validation_plan, assumptions)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [publicId, ctx.business.id, idea.title, idea.what, idea.who, idea.need, idea.investmentLevel, idea.investmentNote, idea.competition,
          idea.differentiation, idea.priceReference, JSON.stringify(idea.validation), JSON.stringify(idea.assumptions)]
      )
    }
    // Mismo orden en que se generaron (la más pertinente primero).
    const saved = await IdeasService.list(ctx.business.id)
    return ids.map(id => saved.find(i => i.publicId === id)).filter((i): i is Idea => i !== undefined)
  },

  async setStatus (businessId: number, publicId: string, status: Idea['status']): Promise<void> {
    const res = await execute('UPDATE business_ideas SET status = ? WHERE business_id = ? AND public_id = ?', [status, businessId, publicId])
    if (res.affectedRows === 0) throw notFound('Esa idea no existe.')
    if (status === 'me_interesa') {
      const idea = (await query<IdeaRow>('SELECT * FROM business_ideas WHERE public_id = ?', [publicId]))[0]
      // Elegirla es una decisión del usuario: queda confirmada en la memoria.
      await MemoryDL.upsert(businessId, { publicId: randomUUID(), topic: 'decision', key: 'idea_elegida', label: 'Idea que le interesa', value: idea.title, status: 'confirmado', source: 'usuario' })
    }
  }
}

// ---------------- Contenido comercial ----------------

export const CONTENT_TYPES = ['instagram', 'facebook', 'whatsapp', 'descripcion', 'promocion', 'cotizacion', 'respuesta', 'argumentos'] as const

export const contentSchema = z.object({
  type: z.enum(CONTENT_TYPES),
  productId: z.string().uuid().nullable().optional(),
  tone: z.enum(['cercano', 'formal', 'entusiasta']).default('cercano'),
  extra: z.string().trim().max(500).nullable().optional()
})

const CONTENT_PROMPT = 'Escribe contenido comercial en español de Chile para el emprendimiento. Usa solo los datos entregados; no inventes características, premios ni cifras. Si falta un dato, deja [completar].'

export const ContentService = {
  async list (businessId: number) {
    const rows = await query<{ public_id: string, type: string, tone: string, body: string, product_name: string | null, created_at: Date }>(
      'SELECT g.public_id, g.type, g.tone, g.body, p.name AS product_name, g.created_at FROM generated_contents g LEFT JOIN products p ON p.id = g.product_id WHERE g.business_id = ? ORDER BY g.created_at DESC LIMIT 50',
      [businessId]
    )
    return rows.map(r => ({ publicId: r.public_id, type: r.type, tone: r.tone, body: r.body, product: r.product_name, createdAt: iso(r.created_at) }))
  },

  async generate (ctx: GenerationContext, input: z.infer<typeof contentSchema>) {
    const route = AIModelRouter.route('contenido', ctx.plan.features)
    await AIUsageService.assertCanSpend(ctx.userId, ctx.plan, route.credits)

    let product: ContentData['product'] = null
    let productRowId: number | null = null
    if (input.productId !== null && input.productId !== undefined) {
      const portfolio = await PricingLogic.portfolio(ctx.business.id)
      const item = portfolio.items.find(i => i.product.publicId === input.productId)
      if (item === undefined) throw notFound('Ese producto no existe.')
      productRowId = (await query<{ id: number }>('SELECT id FROM products WHERE public_id = ?', [input.productId]))[0].id
      // Precio: el que el usuario fijó; si no tiene, no se inventa uno.
      product = { name: item.product.name, description: item.product.description, price: item.product.currentPrice }
    }

    const data: ContentData = { type: input.type as ContentType, tone: input.tone as Tone, businessName: ctx.business.name, comuna: ctx.business.comuna, product, extra: input.extra ?? null }
    const provider = getAIProvider()
    const response = await provider.complete({
      operation: 'contenido', model: route.model, system: CONTENT_PROMPT, maxTokens: route.maxTokens,
      messages: [{ role: 'user', content: JSON.stringify(data) }],
      metadata: { task: 'contenido', content: data }
    })
    await AIUsageService.record({ userId: ctx.userId, businessId: ctx.business.id, conversationId: ctx.conversationId ?? null, operation: 'contenido', tier: route.tier, provider: provider.name, model: route.model, usage: response.usage, credits: route.credits, simulated: response.simulated })

    const publicId = randomUUID()
    await execute('INSERT INTO generated_contents (public_id, business_id, product_id, type, tone, body, model) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [publicId, ctx.business.id, productRowId, input.type, input.tone, response.text, route.model])
    return { publicId, type: input.type, tone: input.tone, body: response.text, product: product?.name ?? null }
  },

  async remove (businessId: number, publicId: string): Promise<void> {
    await execute('DELETE FROM generated_contents WHERE business_id = ? AND public_id = ?', [businessId, publicId])
  }
}
