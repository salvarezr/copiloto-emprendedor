import { useSearchParams } from 'react-router'
import { motion } from 'motion/react'
import { cn } from '@/lib/utils'
import { CalculatorTab } from './CalculatorTab'
import { MaterialsTab } from './MaterialsTab'
import { ChannelsTab, FixedCostsTab, PricingSettingsTab } from './SettingsTabs'

const TABS = [
  { id: 'calculadora', label: 'Calculadora' },
  { id: 'materiales', label: 'Materiales' },
  { id: 'gastos', label: 'Gastos fijos' },
  { id: 'canales', label: 'Canales de venta' },
  { id: 'configuracion', label: 'Configuración' }
] as const

type TabId = typeof TABS[number]['id']

export function CostsPage () {
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find(t => t.id === params.get('tab'))?.id ?? 'calculadora') as TabId

  return (
    <div className='grid gap-6'>
      <div>
        <h1 className='text-3xl font-semibold tracking-tight'>Costos y precios</h1>
        <p className='text-muted-foreground mt-1'>Cuánto te cuesta cada producto y a cuánto venderlo para ganar. Todas las cifras las calcula el sistema con tus datos.</p>
      </div>

      <nav className='-mx-4 overflow-x-auto px-4' aria-label='Secciones'>
        <div className='flex w-max gap-1 border-b'>
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => { const next = new URLSearchParams(params); next.set('tab', t.id); setParams(next, { replace: true }) }}
              className={cn('relative px-3 py-2.5 text-sm transition-colors', tab === t.id ? 'text-foreground font-medium' : 'text-muted-foreground hover:text-foreground')}
            >
              {t.label}
              {tab === t.id && <motion.span layoutId='costs-tab' className='bg-primary absolute inset-x-2 -bottom-px h-0.5 rounded-full' />}
            </button>
          ))}
        </div>
      </nav>

      <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        {tab === 'calculadora' && <CalculatorTab />}
        {tab === 'materiales' && <MaterialsTab />}
        {tab === 'gastos' && <FixedCostsTab />}
        {tab === 'canales' && <ChannelsTab />}
        {tab === 'configuracion' && <PricingSettingsTab />}
      </motion.div>
    </div>
  )
}
