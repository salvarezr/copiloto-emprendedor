import { AppError, logger } from '@copiloto/backend-shared'
import { type BusinessRow, type EffectivePlan, InsightsLogic, MemoryLogic, PricingLogic, type Product, ProductLogic } from '@copiloto/domain'
import type { UiBlock } from '../../businessLogic/AIConversationService'
import { ContentService, IdeasService } from '../../businessLogic/GenerationServices'
import { PendingActionService } from '../../businessLogic/PendingActionService'
import { ResearchService } from '../../businessLogic/ResearchService'
import type { ToolCall, ToolDefinition, ToolResult } from '../types'

/** Contexto de ejecución. El negocio sale de la sesión: el modelo nunca elige sobre qué datos actúa. */
export interface ToolContext {
  userId: number
  business: BusinessRow
  plan: EffectivePlan
  conversationId: number
  screen: { path?: string, productId?: string }
}

interface ToolOutcome { output: unknown, blocks: UiBlock[] }

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Encuentra el producto mencionado: por palabras del nombre, por la pantalla actual o el único que exista. */
async function resolveProduct (ctx: ToolContext, hint: string): Promise<{ product: Product | null, all: Product[] }> {
  const all = await ProductLogic.list(ctx.business.id)
  const text = norm(hint)
  let best: { product: Product, score: number } | null = null
  for (const product of all) {
    const words = norm(product.name).split(/[^a-z0-9ñ]+/).filter(w => w.length >= 3)
    const score = text.includes(norm(product.name)) ? 100 : words.filter(w => text.includes(w)).length
    if (score > 0 && (best === null || score > best.score)) best = { product, score }
  }
  if (best !== null) return { product: best.product, all }
  const onScreen = ctx.screen.productId !== undefined ? all.find(p => p.publicId === ctx.screen.productId) : undefined
  if (onScreen !== undefined) return { product: onScreen, all }
  return { product: all.length === 1 ? all[0] : null, all }
}

function chooseProduct (all: Product[], verb: string): ToolOutcome {
  if (all.length === 0) {
    return {
      output: { ok: false, message: 'Aún no tienes productos registrados. ¿Quieres que agreguemos el primero? Escríbeme "Agregar producto: (nombre)".' },
      blocks: [{ type: 'suggestions', items: ['Agregar producto: '] }]
    }
  }
  return {
    output: { ok: false, message: `¿De qué producto? Tienes: ${all.slice(0, 6).map(p => p.name).join(', ')}.` },
    blocks: [{ type: 'suggestions', items: all.slice(0, 4).map(p => `${verb} ${p.name}`) }]
  }
}

const slug = (s: string) => norm(s).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 50)

interface Tool {
  definition: ToolDefinition
  execute: (ctx: ToolContext, input: Record<string, unknown>) => Promise<ToolOutcome>
}

const object = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false })

const TOOLS: Tool[] = [
  {
    definition: { name: 'get_business_profile', description: 'Lee el perfil del emprendimiento y la memoria, separando datos confirmados de supuestos.', inputSchema: object({}) },
    async execute (ctx) {
      const facts = await MemoryLogic.list(ctx.business.id)
      return {
        output: {
          ok: true,
          business: ctx.business.name,
          confirmed: facts.filter(f => f.status === 'confirmado').map(f => ({ label: f.label, value: f.value })),
          unconfirmed: facts.filter(f => f.status !== 'confirmado').map(f => ({ label: f.label, value: f.value, status: f.status }))
        },
        blocks: []
      }
    }
  },
  {
    definition: { name: 'list_products', description: 'Lista los productos con su costo y precio (calculados por el sistema).', inputSchema: object({}) },
    async execute (ctx) {
      const portfolio = await PricingLogic.portfolio(ctx.business.id)
      return { output: { ok: true, products: portfolio.items.map(i => ({ name: i.product.name, unitCost: i.unitCost, price: i.product.currentPrice, marginPct: i.current?.marginPct ?? null })) }, blocks: [] }
    }
  },
  {
    definition: {
      name: 'calculate_price',
      description: 'Calcula con el motor del sistema el costo unitario y los precios mínimo, objetivo y premium de un producto. ÚSALA SIEMPRE para hablar de cifras.',
      inputSchema: object({ product: { type: 'string', description: 'Nombre del producto' } }, ['product'])
    },
    async execute (ctx, input) {
      const { product, all } = await resolveProduct(ctx, str(input.product))
      if (product === null) return chooseProduct(all, 'Precio de')
      const pricing = await PricingLogic.calculate(ctx.business.id, { productId: product.publicId })
      const data = { productId: product.publicId, product: product.name, unitCost: pricing.result.unitCost, breakdown: pricing.result.breakdown, prices: pricing.result.prices, current: pricing.current, warnings: pricing.result.warnings, channel: pricing.channel?.name ?? null }
      return { output: { ok: true, ...data }, blocks: [{ type: 'price', data }] }
    }
  },
  {
    definition: {
      name: 'update_product_price',
      description: 'Propone cambiar el precio de un producto (el usuario debe confirmar). Usa un nivel calculado (minimo|objetivo|premium) o un monto.',
      inputSchema: object({ product: { type: 'string' }, level: { type: 'string', enum: ['minimo', 'objetivo', 'premium'] }, amount: { type: ['integer', 'null'] } }, ['product'])
    },
    async execute (ctx, input) {
      const { product, all } = await resolveProduct(ctx, str(input.product))
      if (product === null) return chooseProduct(all, 'Usa el precio sugerido para')
      let price = num(input.amount)
      if (price === null) {
        const level = (['minimo', 'objetivo', 'premium'].includes(str(input.level)) ? str(input.level) : 'objetivo') as 'minimo' | 'objetivo' | 'premium'
        const calc = (await PricingLogic.calculate(ctx.business.id, { productId: product.publicId })).result.prices[level]
        if (!calc.feasible) return { output: { ok: false, message: 'Ese precio no es alcanzable con tu canal de venta actual.' }, blocks: [] }
        price = calc.price
      }
      const actionId = await PendingActionService.create(ctx.business.id, ctx.conversationId, 'actualizar_precio', { productId: product.publicId, productName: product.name, price })
      return {
        output: { ok: true, actionId, product: product.name, price },
        blocks: [{ type: 'action', actionId, kind: 'actualizar_precio', title: `Cambiar precio de ${product.name}`, description: `Nuevo precio: $${price.toLocaleString('es-CL')}${product.currentPrice !== null ? ` (hoy $${product.currentPrice.toLocaleString('es-CL')})` : ''}`, status: 'pendiente' }]
      }
    }
  },
  {
    definition: {
      name: 'draft_product',
      description: 'Propone crear un producto en el catálogo (el usuario debe confirmar).',
      inputSchema: object({ name: { type: 'string' }, type: { type: 'string', enum: ['producto', 'servicio'] }, currentPrice: { type: ['integer', 'null'] } }, ['name'])
    },
    async execute (ctx, input) {
      const name = str(input.name).trim().slice(0, 120)
      if (name.length < 2) return { output: { ok: false, message: '¿Cómo se llama el producto?' }, blocks: [] }
      const type = str(input.type) === 'servicio' ? 'servicio' : 'producto'
      const currentPrice = num(input.currentPrice)
      const actionId = await PendingActionService.create(ctx.business.id, ctx.conversationId, 'crear_producto', { name, type, currentPrice })
      return {
        output: { ok: true, actionId, name },
        blocks: [{ type: 'action', actionId, kind: 'crear_producto', title: `Agregar "${name}" a tu catálogo`, description: currentPrice !== null ? `Precio actual: $${currentPrice.toLocaleString('es-CL')}` : 'Luego completas materiales y tiempo para calcular su costo.', status: 'pendiente' }]
      }
    }
  },
  {
    definition: {
      name: 'propose_fact',
      description: 'Guarda algo que dedujiste del usuario como dato NO confirmado (inferido) y le pide confirmación.',
      inputSchema: object({ topic: { type: 'string', enum: ['perfil', 'objetivo', 'cliente', 'preferencia', 'decision', 'producto', 'mercado'] }, label: { type: 'string' }, value: { type: 'string' } }, ['topic', 'label', 'value'])
    },
    async execute (ctx, input) {
      const topic = str(input.topic) as 'perfil'
      const label = str(input.label).slice(0, 120) || 'Dato'
      const value = str(input.value).slice(0, 1000)
      if (value.trim() === '') return { output: { ok: false, message: '¿Qué dato quieres que recuerde?' }, blocks: [] }
      const key = `copiloto_${slug(label)}`
      await MemoryLogic.propose(ctx.business.id, { topic, key, label, value, status: 'inferido', source: 'copiloto' })
      const fact = (await MemoryLogic.list(ctx.business.id)).find(f => f.key === key)
      if (fact === undefined || fact.status === 'confirmado') return { output: { ok: true, label, value, alreadyConfirmed: true }, blocks: [] }
      const actionId = await PendingActionService.create(ctx.business.id, ctx.conversationId, 'confirmar_dato', { factId: fact.publicId, label, value })
      return { output: { ok: true, actionId, label, value }, blocks: [{ type: 'action', actionId, kind: 'confirmar_dato', title: `¿Recuerdo esto? ${label}`, description: value, status: 'pendiente' }] }
    }
  },
  {
    definition: { name: 'get_insights', description: 'Recomendaciones del mentor basadas en los datos reales del negocio (márgenes, pérdidas, alzas de insumos, oportunidades).', inputSchema: object({}) },
    async execute (ctx) {
      const summary = await InsightsLogic.forBusiness(ctx.business.id)
      return { output: { ok: true, insights: summary.insights }, blocks: summary.insights.length > 0 ? [{ type: 'insights', data: { insights: summary.insights.slice(0, 4) } }] : [] }
    }
  },
  {
    definition: { name: 'suggest_business_ideas', description: 'Genera ideas de negocio a partir del perfil (habilidades, tiempo, presupuesto), con supuestos y plan de validación.', inputSchema: object({}) },
    async execute (ctx) {
      const ideas = await IdeasService.generate({ userId: ctx.userId, business: ctx.business, plan: ctx.plan, conversationId: ctx.conversationId })
      return { output: { ok: true, ideas: ideas.map(i => ({ title: i.title, assumptions: i.assumptions })) }, blocks: [{ type: 'ideas', data: { ideas } }] }
    }
  },
  {
    definition: {
      name: 'generate_content',
      description: 'Escribe contenido comercial (instagram, facebook, whatsapp, descripcion, promocion, cotizacion, respuesta, argumentos) usando solo datos guardados.',
      inputSchema: object({ type: { type: 'string', enum: ['instagram', 'facebook', 'whatsapp', 'descripcion', 'promocion', 'cotizacion', 'respuesta', 'argumentos'] }, product: { type: 'string' }, tone: { type: 'string', enum: ['cercano', 'formal', 'entusiasta'] } }, ['type'])
    },
    async execute (ctx, input) {
      const { product } = await resolveProduct(ctx, str(input.product))
      const type = str(input.type) as 'instagram'
      const tone = (['cercano', 'formal', 'entusiasta'].includes(str(input.tone)) ? str(input.tone) : 'cercano') as 'cercano'
      const content = await ContentService.generate({ userId: ctx.userId, business: ctx.business, plan: ctx.plan, conversationId: ctx.conversationId }, { type, tone, productId: product?.publicId ?? null })
      return { output: { ok: true, type, product: content.product }, blocks: [{ type: 'content', data: { contentId: content.publicId, contentType: type, body: content.body, product: content.product } }] }
    }
  },
  {
    definition: {
      name: 'research_market_prices',
      description: 'Abre o consulta la investigación de precios publicados de un producto. Devuelve estadísticas solo con referencias comparables.',
      inputSchema: object({ product: { type: 'string' } }, ['product'])
    },
    async execute (ctx, input) {
      const { product, all } = await resolveProduct(ctx, str(input.product))
      if (product === null) return chooseProduct(all, 'Precios de mercado de')
      const researchId = await ResearchService.forProduct(ctx.business.id, product.publicId, product.name)
      const research = await ResearchService.get(ctx.business.id, researchId)
      const stats = research.stats.published
      const data = { researchId, title: research.title, comparableCount: stats?.count ?? 0, stats, simulated: research.hasSimulatedData }
      return { output: { ok: true, ...data }, blocks: [{ type: 'research', data }] }
    }
  }
]

export const ToolRegistry = {
  definitions (): ToolDefinition[] {
    return TOOLS.map(t => t.definition)
  },

  /** Ejecuta en orden. Un error de una herramienta se informa al modelo, no corta la conversación. */
  async executeAll (ctx: ToolContext, calls: ToolCall[]): Promise<{ results: ToolResult[], blocks: UiBlock[] }> {
    const results: ToolResult[] = []
    const blocks: UiBlock[] = []
    for (const call of calls) {
      const tool = TOOLS.find(t => t.definition.name === call.name)
      if (tool === undefined) {
        results.push({ toolCallId: call.id, name: call.name, output: { ok: false, message: 'Herramienta desconocida.' }, isError: true })
        continue
      }
      try {
        const outcome = await tool.execute(ctx, call.input ?? {})
        results.push({ toolCallId: call.id, name: call.name, output: outcome.output })
        blocks.push(...outcome.blocks)
      } catch (err) {
        // Errores de negocio (sin créditos, límite del plan…) se explican al usuario; los inesperados se registran.
        const known = err instanceof AppError
        if (!known) logger.error('Falló una herramienta del copiloto', { err, tool: call.name })
        results.push({ toolCallId: call.id, name: call.name, output: { ok: false, message: known ? err.message : 'No pude completar esa acción.' }, isError: true })
      }
    }
    return { results, blocks }
  }
}
