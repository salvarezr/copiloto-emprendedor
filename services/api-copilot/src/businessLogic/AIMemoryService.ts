import { type BusinessRow, MemoryLogic, PricingLogic, toNumber } from '@copiloto/domain'

const clp = (n: number) => `$${Math.round(n).toLocaleString('es-CL')}`
const cut = (s: string, n = 200) => (s.length > n ? `${s.slice(0, n)}…` : s)

/**
 * Contexto mínimo para el modelo: perfil, memoria separada por estado y catálogo resumido.
 * Nunca se manda la historia completa del negocio en cada consulta.
 */
export const AIMemoryService = {
  async buildContext (business: BusinessRow): Promise<string> {
    const [facts, portfolio] = await Promise.all([MemoryLogic.list(business.id), PricingLogic.portfolio(business.id)])
    const confirmed = facts.filter(f => f.status === 'confirmado').slice(0, 25)
    const unconfirmed = facts.filter(f => f.status !== 'confirmado').slice(0, 10)

    const lines = [
      `# Emprendimiento: ${business.name} (${business.stage === 'idea' ? 'idea, aún no vende' : 'activo, ya vende'})`,
      [business.category, [business.comuna, business.region].filter(Boolean).join(', ')].filter(Boolean).join(' · '),
      `Configuración: valor hora ${business.hourly_rate_clp === null ? 'sin definir' : clp(toNumber(business.hourly_rate_clp))}, margen objetivo ${toNumber(business.target_margin_pct)}%, ${business.vat_mode === 'con_iva' ? 'con IVA' : 'sin IVA'}.`,
      '',
      '## Datos confirmados por el usuario',
      ...(confirmed.length === 0 ? ['(ninguno)'] : confirmed.map(f => `- ${f.label}: ${cut(f.value)}`)),
      '',
      '## Supuestos e inferencias (NO confirmados: no los trates como hechos)',
      ...(unconfirmed.length === 0 ? ['(ninguno)'] : unconfirmed.map(f => `- [${f.status}] ${f.label}: ${cut(f.value)}`)),
      '',
      '## Productos (cifras calculadas por el sistema)',
      ...(portfolio.items.length === 0
        ? ['(sin productos)']
        : portfolio.items.slice(0, 20).map(i => `- ${i.product.name}: cuesta ${clp(i.unitCost)}${i.current !== null ? `, se vende a ${clp(i.current.price)} (margen ${i.current.marginPct}%)` : ', sin precio'}`))
    ]
    return lines.filter((l, i, all) => !(l === '' && all[i - 1] === '')).join('\n')
  }
}
