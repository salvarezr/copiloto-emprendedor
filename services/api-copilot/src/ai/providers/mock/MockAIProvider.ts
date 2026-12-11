import { randomUUID } from 'node:crypto'
import type { AIProvider, AIRequest, AIResponse, ToolCall, ToolResult } from '../../types'
import { type ContentData, type ContentType, type Tone, renderContent } from './contentTemplates'
import { pickIdeas } from './ideasCatalog'

// Proveedor simulado. Se comporta como un modelo real en lo que importa para probar el producto:
// decide qué herramienta usar, recibe sus resultados y responde con base en ellos.
// Las cifras de sus respuestas salen SIEMPRE de los resultados de las herramientas.

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
const tokens = (s: string) => Math.ceil(s.length / 4)
const clp = (n: number) => `$${Math.round(n).toLocaleString('es-CL')}`

const SUGGESTIONS = ['¿Cuánto debería cobrar por mi producto?', 'Escríbeme un post para Instagram', '¿Cómo va mi negocio?', '¿Qué podría vender?']

interface Plan { text: string, calls: Array<{ name: string, input: Record<string, unknown> }> }

function contentTypeFrom (t: string): ContentType {
  if (/whatsapp|wsp|mensaje/.test(t)) return 'whatsapp'
  if (/facebook/.test(t)) return 'facebook'
  if (/descripci/.test(t)) return 'descripcion'
  if (/promoci|pack|oferta|descuento/.test(t)) return 'promocion'
  if (/cotizaci|presupuesto/.test(t)) return 'cotizacion'
  if (/respuesta|responder|contestar/.test(t)) return 'respuesta'
  if (/argumento|convencer/.test(t)) return 'argumentos'
  return 'instagram'
}

function extractProductName (original: string): string | null {
  const afterColon = original.split(':').slice(1).join(':').trim()
  if (afterColon !== '') return afterColon.replace(/["“”]/g, '').slice(0, 120)
  const m = /(?:producto|servicio)(?:\s+nuevo|\s+nueva)?(?:\s+(?:llamado|llamada|que se llama|de nombre))?\s+(.+?)(?:\s+a\s+\$|\s+que\s+|\s*$)/i.exec(original)
  const name = m?.[1]?.replace(/["“”.]/g, '').trim()
  return name !== undefined && name.length >= 2 ? name.slice(0, 120) : null
}

function extractAmount (t: string): number | null {
  const m = /\$\s?(\d{1,3}(?:\.\d{3})+|\d{3,})/.exec(t) ?? /a\s+(\d{1,3}(?:\.\d{3})+|\d{4,})\s*(?:pesos)?/.exec(t)
  return m === null ? null : Number(m[1].replace(/\./g, ''))
}

/** Decide qué hacer con el mensaje del usuario (solo con herramientas disponibles). */
function planTurn (original: string, available: Set<string>): Plan {
  const t = norm(original)
  const has = (name: string) => available.has(name)

  if (/^(hola|buenas|buen dia|buenos dias|ayuda|que puedes|que haces|como funcionas)/.test(t)) {
    return {
      text: '¡Hola! Soy tu copiloto de negocios. Puedo calcular cuánto te cuesta cada producto y a cuánto venderlo, escribir tus publicaciones y mensajes, revisar cómo va tu negocio y proponerte ideas. ¿Por dónde partimos?',
      calls: []
    }
  }
  if (/(usa|usar|pon|poner|aplica|aplicar|cambia|cambiar|deja|dejar|actualiza|actualizar).*(precio)/.test(t) && has('update_product_price')) {
    const level = /premium/.test(t) ? 'premium' : /(minimo|no perder)/.test(t) ? 'minimo' : 'objetivo'
    return { text: '', calls: [{ name: 'update_product_price', input: { product: original, level, amount: extractAmount(t) } }] }
  }
  if (/(agrega|agregar|crea|crear|registra|registrar|anota|anotar|nuevo|nueva).*(producto|servicio)/.test(t) && has('draft_product')) {
    const name = extractProductName(original)
    if (name === null) return { text: '¡Dale! ¿Cómo se llama el producto? Escríbelo así: "Agregar producto: Vela de soya 180 g".', calls: [] }
    return { text: '', calls: [{ name: 'draft_product', input: { name, type: /servicio/.test(t) ? 'servicio' : 'producto', currentPrice: extractAmount(t) } }] }
  }
  if (/(post|publicaci|instagram|facebook|whatsapp|wsp|descripci|promoci|pack|cotizaci|responder|respuesta|argumento|texto para|mensaje para)/.test(t) && has('generate_content')) {
    const tone: Tone = /formal/.test(t) ? 'formal' : /(entusiasta|divertid|alegre)/.test(t) ? 'entusiasta' : 'cercano'
    return { text: '', calls: [{ name: 'generate_content', input: { type: contentTypeFrom(t), product: original, tone } }] }
  }
  if (/(mercado|competencia|competidor|otros cobran|cobran otros|cuanto cobran|precios de otros)/.test(t) && has('research_market_prices')) {
    return { text: '', calls: [{ name: 'research_market_prices', input: { product: original } }] }
  }
  if (/(como voy|como va|revisa|analiza|recomend|consejo|que hago|siguiente paso|mejorar|crecer)/.test(t) && has('get_insights')) {
    return { text: '', calls: [{ name: 'get_insights', input: {} }] }
  }
  if (/(idea|que (podria |puedo |deberia )?vender|emprender|que negocio|no se que)/.test(t) && has('suggest_business_ideas')) {
    return { text: '', calls: [{ name: 'suggest_business_ideas', input: {} }] }
  }
  if (/(precio|cobrar|cobro|vender|vendo|cuesta|costo|margen|ganancia|gano|calcula)/.test(t) && has('calculate_price')) {
    return { text: '', calls: [{ name: 'calculate_price', input: { product: original } }] }
  }
  if (/(que sabes de mi|mi perfil|que recuerdas|que sabes de mi negocio)/.test(t) && has('get_business_profile')) {
    return { text: '', calls: [{ name: 'get_business_profile', input: {} }] }
  }
  const fact = /(?:recuerda que|ten en cuenta que|mi meta es|mi objetivo es|mis clientes son|le vendo a|mi cliente es)\s+(.+)/.exec(t)
  if (fact !== null && has('propose_fact')) {
    const topic = /meta|objetivo/.test(t) ? 'objetivo' : /client|vendo a/.test(t) ? 'cliente' : 'perfil'
    const label = topic === 'objetivo' ? 'Objetivo' : topic === 'cliente' ? 'Clientes' : 'Dato del negocio'
    const value = original.slice(original.length - fact[1].length).trim()
    return { text: '', calls: [{ name: 'propose_fact', input: { topic, label, value } }] }
  }
  return {
    text: 'Te entiendo, pero para ayudarte bien necesito un poco más de detalle. Por ejemplo, puedo calcular el precio de un producto, escribir una publicación, revisar cómo va tu negocio o proponerte ideas.',
    calls: []
  }
}

type Out = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

/** Redacta la respuesta final usando SOLO lo que devolvieron las herramientas. */
function compose (results: ToolResult[]): string {
  const parts: string[] = []
  for (const r of results) {
    const o = r.output as Out
    if (r.isError === true || o?.ok === false) {
      parts.push(o?.message ?? 'No pude completar eso. ¿Lo intentamos de otra forma?')
      continue
    }
    switch (r.name) {
      case 'calculate_price': {
        const lines = [`Hice el cálculo para **${o.product}**: te cuesta ${clp(o.unitCost)} hacer cada unidad.`]
        lines.push(`Para no perder necesitas cobrar al menos ${clp(o.prices.minimo.price)}.`)
        if (o.prices.objetivo.feasible) lines.push(`Con tu margen objetivo, el precio sugerido es **${clp(o.prices.objetivo.price)}** y ganarías ${clp(o.prices.objetivo.profit)} por unidad.`)
        if (o.current !== null) {
          lines.push(o.current.profit < 0
            ? `Ojo: con tu precio actual (${clp(o.current.price)}) estás perdiendo ${clp(-o.current.profit)} por unidad.`
            : `Con tu precio actual (${clp(o.current.price)}) ganas ${clp(o.current.profit)} por unidad.`)
        }
        if (o.warnings.length > 0) lines.push(`Un detalle: ${o.warnings[0].message}`)
        parts.push(lines.join(' '))
        break
      }
      case 'update_product_price':
        parts.push(`Te dejé lista la propuesta para cambiar el precio de **${o.product}** a ${clp(o.price)}. Confírmala abajo y la aplico.`)
        break
      case 'draft_product':
        parts.push(`Preparé el producto **${o.name}**. Confírmalo abajo y lo agrego a tu catálogo; después podemos completar sus materiales y tiempo para calcular su costo.`)
        break
      case 'generate_content':
        parts.push(`Aquí tienes una propuesta${o.product !== null ? ` para **${o.product}**` : ''}. Revísala y ajústala a tu estilo antes de publicarla.`)
        break
      case 'research_market_prices':
        parts.push(o.comparableCount > 0
          ? `En tu investigación de **${o.title}** tienes ${o.comparableCount} referencia(s) comparable(s): mediana ${clp(o.stats.median)} (de ${clp(o.stats.min)} a ${clp(o.stats.max)}). Recuerda que son precios publicados, no necesariamente vendidos.`
          : `Abrí una investigación de mercado para **${o.title}**, pero aún no tiene referencias comparables. Agrega precios publicados que encuentres (con su fuente) en la sección Mercado y te ayudo a compararlos.`)
        break
      case 'get_insights':
        parts.push(o.insights.length === 0
          ? 'Revisé tu negocio y no veo alertas por ahora. ¡Buen trabajo! Un buen próximo paso es preparar contenido para vender más.'
          : `Revisé tu negocio. Lo más importante: ${o.insights.slice(0, 3).map((i: Out) => `**${i.title}** (${i.text})`).join(' · ')}`)
        break
      case 'suggest_business_ideas':
        parts.push(`Con lo que me contaste, te propongo ${o.ideas.length} ideas. Son puntos de partida: todo lo marcado como supuesto hay que validarlo antes de invertir. Marca la que más te interese.`)
        break
      case 'get_business_profile':
        parts.push(`Esto es lo que sé de **${o.business}**: ${o.confirmed.length} dato(s) confirmado(s)${o.unconfirmed.length > 0 ? ` y ${o.unconfirmed.length} sin confirmar (supuestos o inferencias)` : ''}. Puedes revisarlos y corregirlos en Mi emprendimiento.`)
        break
      case 'propose_fact':
        parts.push(`Anotado como dato por confirmar: "${o.value}". ¿Es correcto?`)
        break
      default:
        parts.push('Listo.')
    }
  }
  return parts.join('\n\n')
}

function ideasJson (metadata: Out): string {
  const skills = (metadata.skills as string[] | undefined) ?? []
  const budget = (metadata.budgetClp as number | null | undefined) ?? null
  // Sin umbrales inventados: el nivel es cualitativo y la cifra real sale de listar los materiales.
  const levelText = { baja: 'Inversión baja: se puede partir con materiales para pocas unidades.', media: 'Inversión media: requiere algunos materiales o herramientas adicionales.', alta: 'Inversión alta: requiere herramientas o equipamiento.' }
  const ideas = pickIdeas(skills).map(idea => {
    return {
      ...idea,
      investmentNote: `${levelText[idea.investmentLevel]} ${budget === null ? 'Calcula la cifra real' : `Tu presupuesto es ${clp(budget)}: confirma si alcanza`} listando los materiales en Costos y precios.`,
      competition: 'Por observar: busca en Instagram, ferias y marketplaces cuántos ofrecen algo similar en tu zona.',
      priceReference: 'Por investigar: registra al menos 5 precios publicados de productos comparables en Mercado.',
      assumptions: ['Hay personas cerca de ti dispuestas a pagar por esto (hay que validarlo).', 'Puedes producirlo en el tiempo que tienes disponible.']
    }
  })
  return JSON.stringify({ ideas })
}

export class MockAIProvider implements AIProvider {
  readonly name = 'mock' as const

  async complete (request: AIRequest): Promise<AIResponse> {
    const inputTokens = tokens(request.system) + tokens(JSON.stringify(request.messages)) + tokens(JSON.stringify(request.tools ?? []))
    const done = (text: string, toolCalls: ToolCall[] = []): AIResponse => ({
      text,
      toolCalls,
      usage: { inputTokens, outputTokens: tokens(text) + tokens(JSON.stringify(toolCalls)), cacheReadTokens: 0 },
      stopReason: toolCalls.length > 0 ? 'tool_use' : 'end_turn',
      simulated: true
    })
    const metadata = (request.metadata ?? {}) as Out

    // Tareas que no son chat (pasan igualmente por el proveedor, como pasarán con la IA real).
    if (metadata.task === 'ideas') return done(ideasJson(metadata))
    if (metadata.task === 'contenido') return done(renderContent(metadata.content as ContentData))
    if (metadata.task === 'resumen') return done(String(metadata.fallbackSummary ?? ''))

    const last = request.messages[request.messages.length - 1]
    if (last === undefined) return done('¿En qué te ayudo?')
    if (last.role === 'tool') return done(compose(last.results))
    if (last.role !== 'user') return done('¿En qué más te ayudo?')

    const plan = planTurn(last.content, new Set((request.tools ?? []).map(t => t.name)))
    return done(plan.text, plan.calls.map(c => ({ id: `mock_${randomUUID()}`, name: c.name, input: c.input })))
  }
}

export const MOCK_SUGGESTIONS = SUGGESTIONS
