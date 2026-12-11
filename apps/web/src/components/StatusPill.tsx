import type { FactStatus } from '@/services/business'
import { cn } from '@/lib/utils'

export const STATUS_INFO: Record<FactStatus, { label: string, hint: string, className: string }> = {
  confirmado: { label: 'Confirmado', hint: 'Lo dijiste o lo revisaste tú.', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  supuesto: { label: 'Supuesto', hint: 'Una hipótesis que aún hay que validar.', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  inferido: { label: 'Inferido', hint: 'El copiloto lo dedujo de la conversación.', className: 'bg-violet-50 text-violet-700 border-violet-200' },
  investigado: { label: 'Investigado', hint: 'Viene de una investigación externa, con fuente.', className: 'bg-sky-50 text-sky-700 border-sky-200' }
}

export function StatusPill ({ status, className }: { status: FactStatus, className?: string }) {
  const info = STATUS_INFO[status]
  return (
    <span title={info.hint} className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap', info.className, className)}>
      {info.label}
    </span>
  )
}
