import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { motion } from 'motion/react'
import { AlertTriangle, ArrowRight, Info, Lightbulb } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type ApiError } from '@/services/http'
import { cn } from '@/lib/utils'

export interface Insight {
  id: string
  severity: 'alerta' | 'atencion' | 'oportunidad'
  title: string
  text: string
  action?: { label: string, to: string }
}

export interface HomeSummary {
  productCount: number
  pricedCount: number
  averageMarginPct: number | null
  insights: Insight[]
}

export const homeKey = ['home'] as const

export function useHomeSummary (enabled: boolean) {
  return useQuery<HomeSummary, ApiError>({
    queryKey: homeKey,
    queryFn: () => api<HomeSummary>('/api/core/home'),
    enabled,
    staleTime: 30_000
  })
}

const ICONS = { alerta: AlertTriangle, atencion: Info, oportunidad: Lightbulb }
const STYLES = {
  alerta: 'text-destructive bg-destructive/10',
  atencion: 'text-amber-700 bg-amber-100',
  oportunidad: 'text-primary bg-accent'
}

export function HomeInsights ({ summary, loading }: { summary?: HomeSummary, loading: boolean }) {
  if (loading) return <Skeleton className='h-28 rounded-2xl' />
  if (summary === undefined) return null

  return (
    <div className='grid gap-4'>
      <div className='grid grid-cols-3 gap-3'>
        {[
          { label: 'Productos', value: String(summary.productCount) },
          { label: 'Con precio calculado', value: String(summary.pricedCount) },
          { label: 'Margen promedio', value: summary.averageMarginPct === null ? '—' : `${Math.round(summary.averageMarginPct)}%` }
        ].map(stat => (
          <div key={stat.label} className='bg-card rounded-2xl border p-4'>
            <p className='text-muted-foreground text-xs'>{stat.label}</p>
            <p className='mt-1 text-2xl font-semibold tracking-tight'>{stat.value}</p>
          </div>
        ))}
      </div>

      {summary.insights.length > 0 && (
        <section className='bg-card rounded-2xl border p-6'>
          <h2 className='font-medium'>Recomendaciones del copiloto</h2>
          <ul className='mt-4 grid gap-3'>
            {summary.insights.slice(0, 4).map((insight, index) => {
              const Icon = ICONS[insight.severity]
              return (
                <motion.li key={insight.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.06 }}
                  className='flex gap-3'>
                  <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', STYLES[insight.severity])}><Icon className='size-4' /></span>
                  <div className='min-w-0 flex-1'>
                    <p className='text-sm font-medium'>{insight.title}</p>
                    <p className='text-muted-foreground text-sm'>{insight.text}</p>
                    {insight.action !== undefined && (
                      <Link to={insight.action.to} className='text-primary mt-1 inline-flex items-center gap-1 text-sm font-medium hover:underline'>
                        {insight.action.label} <ArrowRight className='size-3.5' />
                      </Link>
                    )}
                  </div>
                </motion.li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
