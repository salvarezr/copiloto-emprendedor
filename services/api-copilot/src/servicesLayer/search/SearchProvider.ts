// Búsqueda de precios publicados. En local SOLO existe el proveedor simulado:
// sus resultados son ficticios y así se guardan y se muestran.

export interface SearchQuery {
  title: string
  attributes: Record<string, string | null>
}

export interface SearchItem {
  title: string
  price: number
  sourceName: string
  url: string | null
  attributes: Record<string, string>
  comparable: boolean
  reason: string | null
}

export interface SearchProvider {
  readonly name: 'mock' | 'real'
  search: (query: SearchQuery) => Promise<SearchItem[]>
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const FAKE = 'Datos ficticios de prueba'

const FIXTURES: Array<{ keywords: string[], items: SearchItem[] }> = [
  {
    keywords: ['vela'],
    items: [
      { title: '[Ficticio] Vela de soya 180 g en frasco — Tienda A', price: 4500, sourceName: FAKE, url: null, attributes: { tamaño: '180 g', material: 'soya' }, comparable: true, reason: null },
      { title: '[Ficticio] Vela aromática soya 200 g — Tienda B', price: 5990, sourceName: FAKE, url: null, attributes: { tamaño: '200 g', material: 'soya' }, comparable: true, reason: null },
      { title: '[Ficticio] Vela soya 150 g personalizada — Tienda C', price: 6500, sourceName: FAKE, url: null, attributes: { tamaño: '150 g', personalización: 'sí' }, comparable: true, reason: null },
      { title: '[Ficticio] Vela de parafina 180 g — Tienda D', price: 2990, sourceName: FAKE, url: null, attributes: { tamaño: '180 g', material: 'parafina' }, comparable: false, reason: 'Otro material (parafina)' },
      { title: '[Ficticio] Set 3 velas soya 100 g — Tienda E', price: 9990, sourceName: FAKE, url: null, attributes: { presentación: 'set de 3' }, comparable: false, reason: 'Es un set, no una unidad' },
      { title: '[Ficticio] Vela soya 180 g madera — Tienda F', price: 4990, sourceName: FAKE, url: null, attributes: { tamaño: '180 g', material: 'soya' }, comparable: true, reason: null }
    ]
  },
  {
    keywords: ['torta', 'queque', 'pastel'],
    items: [
      { title: '[Ficticio] Torta 15 personas — Pastelería A', price: 24990, sourceName: FAKE, url: null, attributes: { tamaño: '15 personas' }, comparable: true, reason: null },
      { title: '[Ficticio] Torta temática 15 personas — Pastelería B', price: 32000, sourceName: FAKE, url: null, attributes: { tamaño: '15 personas', personalización: 'sí' }, comparable: true, reason: null },
      { title: '[Ficticio] Torta 30 personas — Pastelería C', price: 42000, sourceName: FAKE, url: null, attributes: { tamaño: '30 personas' }, comparable: false, reason: 'Tamaño distinto (30 personas)' },
      { title: '[Ficticio] Torta 15 personas — Pastelería D', price: 21990, sourceName: FAKE, url: null, attributes: { tamaño: '15 personas' }, comparable: true, reason: null }
    ]
  },
  {
    keywords: ['gorro', 'bufanda', 'tejid', 'manta'],
    items: [
      { title: '[Ficticio] Gorro tejido a mano lana — Tienda A', price: 12990, sourceName: FAKE, url: null, attributes: { material: 'lana' }, comparable: true, reason: null },
      { title: '[Ficticio] Gorro acrílico — Tienda B', price: 5990, sourceName: FAKE, url: null, attributes: { material: 'acrílico', hecho: 'máquina' }, comparable: false, reason: 'Hecho a máquina' },
      { title: '[Ficticio] Gorro lana merino — Tienda C', price: 18990, sourceName: FAKE, url: null, attributes: { material: 'merino' }, comparable: true, reason: null }
    ]
  }
]

class MockSearchProvider implements SearchProvider {
  readonly name = 'mock' as const

  async search (query: SearchQuery): Promise<SearchItem[]> {
    const text = norm(query.title)
    return FIXTURES.find(f => f.keywords.some(k => text.includes(k)))?.items ?? []
  }
}

export function getSearchProvider (): SearchProvider {
  const mode = process.env.SEARCH_PROVIDER ?? 'mock'
  if (mode !== 'mock') throw new Error(`SEARCH_PROVIDER "${mode}" todavía no está implementado (Fase 5).`)
  return new MockSearchProvider()
}
