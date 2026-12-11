import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { AppError, execute, notFound, query, queryOne } from '@copiloto/backend-shared'
import { type EffectivePlan, PlanLogic, PricingLogic, ProductLogic, iso, optionalText } from '@copiloto/domain'
import { getSearchProvider } from '../servicesLayer/search/SearchProvider'
import { AIUsageService } from './AIUsageService'

export const researchSchema = z.object({
  title: z.string().trim().min(2, 'Describe qué producto investigas.').max(160),
  productId: z.string().uuid().nullable().optional(),
  attributes: z.object({
    tamano: optionalText(80),
    material: optionalText(80),
    calidad: optionalText(80),
    personalizacion: optionalText(80),
    presentacion: optionalText(80),
    ubicacion: optionalText(80)
  }).partial().default({})
})

export const refSchema = z.object({
  title: z.string().trim().min(2, 'Describe el producto de referencia.').max(200),
  price: z.coerce.number().int().min(1, 'Ingresa el precio.').max(100_000_000),
  priceType: z.enum(['publicado', 'vendido']).default('publicado'),
  sourceName: z.string().trim().min(2, 'Indica la fuente (tienda, red social, feria…).').max(120),
  url: z.string().trim().url('El enlace no es válido.').max(500).nullable().optional().or(z.literal('').transform(() => null)),
  isComparable: z.boolean().default(true),
  reason: optionalText(300),
  observedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida.').optional()
})

interface ResearchRow { id: number, public_id: string, title: string, product_id: number | null, attributes: Record<string, string | null>, created_at: Date, updated_at: Date }
interface RefRow { id: number, public_id: string, title: string, price: number, price_type: 'publicado' | 'vendido', source_name: string, url: string | null, attributes: Record<string, string> | null, is_comparable: number, reason: string | null, origin: string, observed_at: Date | string }

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid]
}

/** Estadísticas determinísticas: solo con referencias comparables y separando publicado de vendido. */
export function computeStats (refs: Array<{ price: number, priceType: 'publicado' | 'vendido', isComparable: boolean }>) {
  const stat = (prices: number[]) => prices.length === 0
    ? null
    : { count: prices.length, min: Math.min(...prices), max: Math.max(...prices), mean: Math.round(prices.reduce((a, b) => a + b, 0) / prices.length), median: median(prices) }
  const comparable = refs.filter(r => r.isComparable)
  return {
    published: stat(comparable.filter(r => r.priceType === 'publicado').map(r => r.price)),
    sold: stat(comparable.filter(r => r.priceType === 'vendido').map(r => r.price)),
    excluded: refs.length - comparable.length
  }
}

const toRef = (r: RefRow) => ({
  publicId: r.public_id,
  title: r.title,
  price: Number(r.price),
  priceType: r.price_type,
  sourceName: r.source_name,
  url: r.url,
  attributes: r.attributes ?? {},
  isComparable: r.is_comparable === 1,
  reason: r.reason,
  origin: r.origin as 'usuario' | 'busqueda' | 'busqueda_simulada',
  observedAt: typeof r.observed_at === 'string' ? r.observed_at.slice(0, 10) : new Date(r.observed_at).toISOString().slice(0, 10)
})

const today = () => new Date().toISOString().slice(0, 10)

export const ResearchService = {
  async list (businessId: number) {
    const rows = await query<ResearchRow & { ref_count: number, product_name: string | null }>(
      `SELECT r.*, p.name AS product_name, (SELECT COUNT(*) FROM market_price_refs x WHERE x.research_id = r.id) AS ref_count
         FROM market_research r LEFT JOIN products p ON p.id = r.product_id WHERE r.business_id = ? ORDER BY r.updated_at DESC`,
      [businessId]
    )
    return rows.map(r => ({ publicId: r.public_id, title: r.title, product: r.product_name, refCount: Number(r.ref_count), updatedAt: iso(r.updated_at) }))
  },

  async requireRow (businessId: number, publicId: string): Promise<ResearchRow> {
    const row = await queryOne<ResearchRow>('SELECT * FROM market_research WHERE business_id = ? AND public_id = ?', [businessId, publicId])
    if (row === null) throw notFound('Esa investigación no existe.')
    return row
  },

  async create (businessId: number, input: z.infer<typeof researchSchema>): Promise<string> {
    const productId = input.productId === null || input.productId === undefined ? null : (await ProductLogic.requireRow(businessId, input.productId)).id
    const publicId = randomUUID()
    await execute('INSERT INTO market_research (public_id, business_id, product_id, title, attributes) VALUES (?, ?, ?, ?, ?)',
      [publicId, businessId, productId, input.title, JSON.stringify(input.attributes)])
    return publicId
  },

  /** Investigación existente del producto o una nueva (lo usa el copiloto). */
  async forProduct (businessId: number, productPublicId: string, productName: string): Promise<string> {
    const product = await ProductLogic.requireRow(businessId, productPublicId)
    const existing = await queryOne<{ public_id: string }>('SELECT public_id FROM market_research WHERE business_id = ? AND product_id = ? ORDER BY updated_at DESC LIMIT 1', [businessId, product.id])
    return existing?.public_id ?? await ResearchService.create(businessId, { title: productName, productId: productPublicId, attributes: {} })
  },

  async remove (businessId: number, publicId: string): Promise<void> {
    const row = await ResearchService.requireRow(businessId, publicId)
    await execute('DELETE FROM market_research WHERE id = ?', [row.id])
  },

  async get (businessId: number, publicId: string) {
    const row = await ResearchService.requireRow(businessId, publicId)
    const refs = (await query<RefRow>('SELECT * FROM market_price_refs WHERE research_id = ? ORDER BY price', [row.id])).map(toRef)
    const stats = computeStats(refs)

    // Comparación con el producto propio (cifras del motor de precios).
    let product: { publicId: string, name: string, currentPrice: number | null, suggestedPrice: number | null, minimumPrice: number } | null = null
    if (row.product_id !== null) {
      const [portfolio, match] = await Promise.all([
        PricingLogic.portfolio(businessId),
        queryOne<{ public_id: string }>('SELECT public_id FROM products WHERE id = ? AND business_id = ? AND deleted_at IS NULL', [row.product_id, businessId])
      ])
      const own = portfolio.items.find(i => i.product.publicId === match?.public_id)
      if (own !== undefined) product = { publicId: own.product.publicId, name: own.product.name, currentPrice: own.product.currentPrice, suggestedPrice: own.suggestedPrice, minimumPrice: own.minimumPrice }
    }

    return {
      publicId: row.public_id,
      title: row.title,
      attributes: row.attributes,
      product,
      refs,
      stats,
      hasSimulatedData: refs.some(r => r.origin === 'busqueda_simulada'),
      updatedAt: iso(row.updated_at)
    }
  },

  async addRef (businessId: number, researchId: string, input: z.infer<typeof refSchema>) {
    const row = await ResearchService.requireRow(businessId, researchId)
    if (!input.isComparable && (input.reason === null || input.reason === undefined)) throw new AppError(400, 'validacion', 'Indica por qué no es comparable.', [{ campo: 'reason', mensaje: 'Indica por qué no es comparable.' }])
    await execute(
      `INSERT INTO market_price_refs (public_id, research_id, title, price, price_type, source_name, url, is_comparable, reason, origin, observed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'usuario', ?)`,
      [randomUUID(), row.id, input.title, input.price, input.priceType, input.sourceName, input.url ?? null, input.isComparable ? 1 : 0, input.reason ?? null, input.observedAt ?? today()]
    )
    await execute('UPDATE market_research SET updated_at = NOW(3) WHERE id = ?', [row.id])
  },

  async setComparable (businessId: number, researchId: string, refId: string, isComparable: boolean, reason: string | null) {
    const row = await ResearchService.requireRow(businessId, researchId)
    const res = await execute('UPDATE market_price_refs SET is_comparable = ?, reason = ? WHERE research_id = ? AND public_id = ?', [isComparable ? 1 : 0, isComparable ? null : reason, row.id, refId])
    if (res.affectedRows === 0) throw notFound('Esa referencia no existe.')
  },

  async removeRef (businessId: number, researchId: string, refId: string) {
    const row = await ResearchService.requireRow(businessId, researchId)
    await execute('DELETE FROM market_price_refs WHERE research_id = ? AND public_id = ?', [row.id, refId])
  },

  /**
   * Búsqueda automática (plan Crece o superior). Resultados cacheados 14 días y reutilizables
   * entre usuarios: los precios publicados no son datos privados.
   */
  async search (userId: number, plan: EffectivePlan, businessId: number, researchId: string) {
    await PlanLogic.requireFeature(userId, 'investigacion_mercado', 'La búsqueda automática de precios está disponible desde el plan Crece. Mientras tanto, puedes agregar referencias a mano.')
    const usage = await AIUsageService.summary(userId, plan)
    if (usage.research.used >= usage.research.limit) {
      throw new AppError(402, 'limite_plan', `Usaste las ${usage.research.limit} búsquedas de mercado de tu plan este mes.`)
    }
    const row = await ResearchService.requireRow(businessId, researchId)
    const provider = getSearchProvider()
    const cacheKey = createHash('sha256').update(JSON.stringify({ t: row.title.toLowerCase().trim(), a: row.attributes })).digest('hex')
    const cached = await queryOne<{ results: unknown }>('SELECT results FROM market_search_cache WHERE cache_key = ? AND provider = ? AND expires_at > NOW(3)', [cacheKey, provider.name])
    const items = (cached?.results as Awaited<ReturnType<typeof provider.search>> | undefined) ?? await provider.search({ title: row.title, attributes: row.attributes })
    if (cached === null) {
      await execute('INSERT INTO market_search_cache (cache_key, provider, results, expires_at) VALUES (?, ?, ?, NOW(3) + INTERVAL 14 DAY) AS n ON DUPLICATE KEY UPDATE results = n.results, expires_at = n.expires_at',
        [cacheKey, provider.name, JSON.stringify(items)])
    }
    const origin = provider.name === 'mock' ? 'busqueda_simulada' : 'busqueda'
    for (const item of items) {
      await execute(
        `INSERT INTO market_price_refs (public_id, research_id, title, price, price_type, source_name, url, attributes, is_comparable, reason, origin, observed_at)
         VALUES (?, ?, ?, ?, 'publicado', ?, ?, ?, ?, ?, ?, ?)`,
        [randomUUID(), row.id, item.title, item.price, item.sourceName, item.url, JSON.stringify(item.attributes), item.comparable ? 1 : 0, item.reason, origin, today()]
      )
    }
    await AIUsageService.record({
      userId, businessId, conversationId: null, operation: 'mercado', tier: 'avanzado', provider: provider.name, model: `search-${provider.name}`,
      usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 }, credits: 0, simulated: provider.name === 'mock'
    })
    return { added: items.length, fromCache: cached !== null }
  }
}
