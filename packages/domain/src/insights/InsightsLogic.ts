import { CatalogLogic } from '../catalog/CatalogLogic'
import { PricingLogic } from '../pricing/PricingLogic'
import { toNumber } from '../shared'

// Mentor del negocio: reglas determinísticas sobre datos reales (sin IA).
// La IA puede explicarlas en la conversación, pero no las inventa.

export interface Insight {
  id: string
  severity: 'alerta' | 'atencion' | 'oportunidad'
  title: string
  text: string
  action?: { label: string, to: string }
}

const clp = (value: number) => `$${Math.round(value).toLocaleString('es-CL')}`
const ORDER = { alerta: 0, atencion: 1, oportunidad: 2 }

export const InsightsLogic = {
  async forBusiness (businessId: number) {
    const [portfolio, materials] = await Promise.all([PricingLogic.portfolio(businessId), CatalogLogic.listMaterials(businessId)])
    const { business, items } = portfolio
    const insights: Insight[] = []
    const target = toNumber(business.target_margin_pct)

    if (items.length === 0) {
      insights.push({
        id: 'sin-productos', severity: 'oportunidad', title: 'Agrega tu primer producto',
        text: 'Con sus materiales y tu tiempo calculamos cuánto te cuesta de verdad y a cuánto venderlo.',
        action: { label: 'Agregar producto', to: '/app/productos?nuevo=1' }
      })
    }

    if ((business.hourly_rate_clp === null || toNumber(business.hourly_rate_clp) === 0) && items.some(i => i.product.laborMinutesPerBatch > 0)) {
      insights.push({
        id: 'sin-valor-hora', severity: 'atencion', title: 'Tu trabajo no se está cobrando',
        text: 'Aún no defines cuánto vale tu hora, así que el costo de tus productos no incluye tu tiempo.',
        action: { label: 'Definir valor de mi hora', to: '/app/costos?tab=configuracion' }
      })
    }

    if (portfolio.fixedCostsTotal > 0 && (business.monthly_units_estimate === null || toNumber(business.monthly_units_estimate) === 0)) {
      insights.push({
        id: 'sin-unidades-mes', severity: 'atencion', title: 'Tus gastos fijos no están repartidos',
        text: `Tienes ${clp(portfolio.fixedCostsTotal)} en gastos fijos al mes, pero falta saber cuántas unidades vendes para repartirlos.`,
        action: { label: 'Completar', to: '/app/costos?tab=configuracion' }
      })
    }

    for (const item of items) {
      const link = `/app/costos?producto=${item.product.publicId}`
      if (item.current !== null && item.current.profit < 0) {
        insights.push({
          id: `perdida-${item.product.publicId}`, severity: 'alerta', title: `${item.product.name}: estás perdiendo plata`,
          text: `Con el precio actual (${clp(item.current.price)}) pierdes ${clp(-item.current.profit)} por unidad. Para no perder necesitas al menos ${clp(item.minimumPrice)}.`,
          action: { label: 'Revisar precio', to: link }
        })
      } else if (item.current !== null && item.current.marginPct < target) {
        insights.push({
          id: `margen-bajo-${item.product.publicId}`, severity: 'atencion', title: `Margen bajo en ${item.product.name}`,
          text: `Ganas ${clp(item.current.profit)} por unidad (${item.current.marginPct}%), bajo tu objetivo de ${target}%.${item.suggestedPrice !== null ? ` Precio sugerido: ${clp(item.suggestedPrice)}.` : ''}`,
          action: { label: 'Ver opciones', to: link }
        })
      } else if (item.current === null) {
        insights.push({
          id: `sin-precio-${item.product.publicId}`, severity: 'oportunidad', title: `Ponle precio a ${item.product.name}`,
          text: item.suggestedPrice !== null ? `Según tus costos, el precio sugerido es ${clp(item.suggestedPrice)}.` : 'Calcula su precio con tus costos reales.',
          action: { label: 'Calcular precio', to: link }
        })
      }
    }

    // Insumos que subieron de precio (≥ 5%) y que se usan en productos.
    for (const m of materials) {
      if (m.previousUnitCost === null || m.previousUnitCost <= 0 || m.usedIn === 0) continue
      const change = ((m.unitCost - m.previousUnitCost) / m.previousUnitCost) * 100
      if (change >= 5) {
        insights.push({
          id: `alza-${m.publicId}`, severity: 'atencion', title: `${m.name} subió ${Math.round(change)}%`,
          text: `Se usa en ${m.usedIn} producto(s). Revisa si sus precios siguen dejándote margen.`,
          action: { label: 'Revisar productos', to: '/app/productos' }
        })
      }
    }

    // Venta cruzada: dos productos con buen margen se pueden ofrecer como pack.
    const healthy = items.filter(i => i.current !== null && i.current.marginPct >= target)
    if (healthy.length >= 2) {
      insights.push({
        id: 'pack', severity: 'oportunidad', title: `Arma un pack con ${healthy[0].product.name} y ${healthy[1].product.name}`,
        text: 'Ambos tienen buen margen: un pack con un pequeño descuento puede subir tu venta promedio.',
        action: { label: 'Crear promoción', to: `/app/contenido?tipo=promocion&producto=${healthy[0].product.publicId}` }
      })
    }

    return {
      productCount: items.length,
      pricedCount: items.filter(i => i.hasCalculation || i.current !== null).length,
      averageMarginPct: portfolio.averageMarginPct,
      insights: insights.sort((a, b) => ORDER[a.severity] - ORDER[b.severity])
    }
  }
}
