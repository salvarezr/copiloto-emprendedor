import { Fragment, type ReactNode, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { motion } from 'motion/react'
import { AlertTriangle, ArrowRight, Check, Copy, Heart, Info, Lightbulb, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { StatusPill } from '@/components/StatusPill'
import { homeKey } from '@/pages/app/HomeInsights'
import { keys } from '@/services/catalog'
import { type Idea, type UiBlock, copilotApi, copilotKeys } from '@/services/copilot'
import { memoryKey } from '@/services/business'
import type { ApiError } from '@/services/http'
import { cn, formatCLP } from '@/lib/utils'

/** Negritas **así** y saltos de línea, sin interpretar HTML. */
export function RichText ({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').map((line, i, all) => (
        <Fragment key={i}>
          {line.split(/(\*\*[^*]+\*\*)/g).map((part, j) => part.startsWith('**') && part.endsWith('**') ? <strong key={j}>{part.slice(2, -2)}</strong> : part)}
          {i < all.length - 1 && <br />}
        </Fragment>
      ))}
    </>
  )
}

function Card ({ children, className }: { children: ReactNode, className?: string }) {
  return <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cn('bg-card rounded-xl border p-3.5 text-sm', className)}>{children}</motion.div>
}

function PriceBlock ({ data }: { data: Extract<UiBlock, { type: 'price' }>['data'] }) {
  return (
    <Card>
      <div className='flex items-baseline justify-between gap-2'>
        <p className='font-medium'>{data.product}</p>
        <p className='text-muted-foreground text-xs'>Te cuesta <span className='text-foreground font-semibold'>{formatCLP(data.unitCost)}</span></p>
      </div>
      <div className='mt-3 grid grid-cols-3 gap-2 text-center'>
        {(['minimo', 'objetivo', 'premium'] as const).map(key => {
          const level = data.prices[key]
          return (
            <div key={key} className={cn('rounded-lg p-2', key === 'objetivo' ? 'bg-accent' : 'bg-muted/60')}>
              <p className='text-muted-foreground text-[11px]'>{key === 'minimo' ? 'No perder' : key === 'objetivo' ? 'Sugerido' : 'Premium'}</p>
              <p className='font-semibold'>{level.feasible ? formatCLP(level.price) : '—'}</p>
            </div>
          )
        })}
      </div>
      {data.current !== null && (
        <p className={cn('mt-2 text-xs', data.current.profit < 0 ? 'text-destructive' : 'text-muted-foreground')}>
          Hoy a {formatCLP(data.current.price)}: {data.current.profit < 0 ? `pierdes ${formatCLP(-data.current.profit)}` : `ganas ${formatCLP(data.current.profit)}`} por unidad.
        </p>
      )}
      <Link to={`/app/costos?producto=${data.productId}`} className='text-primary mt-2 inline-flex items-center gap-1 text-xs font-medium hover:underline'>Ver detalle en la calculadora <ArrowRight className='size-3' /></Link>
    </Card>
  )
}

function ActionBlock ({ block, conversationId }: { block: Extract<UiBlock, { type: 'action' }>, conversationId: string }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState(block.status)
  const resolve = useMutation<{ message: string }, ApiError, 'accept' | 'reject'>({
    mutationFn: kind => (kind === 'accept' ? copilotApi.accept(block.actionId) : copilotApi.reject(block.actionId)),
    onSuccess: (res, kind) => {
      setStatus(kind === 'accept' ? 'aceptada' : 'rechazada')
      toast.success(res.message)
      for (const key of [keys.products, homeKey, memoryKey, ['pricing'], copilotKeys.conversation(conversationId)]) void queryClient.invalidateQueries({ queryKey: key })
    },
    onError: e => toast.error(e.message, e.code === 'limite_plan' ? { action: { label: 'Ver planes', onClick: () => { window.location.href = '/app/suscripcion' } } } : undefined)
  })

  return (
    <Card className={cn(status === 'pendiente' && 'border-primary/40 bg-accent/30')}>
      <p className='font-medium'>{block.title}</p>
      <p className='text-muted-foreground mt-0.5'>{block.description}</p>
      {status === 'pendiente'
        ? (
          <div className='mt-3 flex gap-2'>
            <Button size='sm' onClick={() => resolve.mutate('accept')} disabled={resolve.isPending}>
              {resolve.isPending && resolve.variables === 'accept' ? <Loader2 className='animate-spin' /> : <Check />} {block.kind === 'confirmar_dato' ? 'Sí, es correcto' : 'Confirmar'}
            </Button>
            <Button size='sm' variant='ghost' onClick={() => resolve.mutate('reject')} disabled={resolve.isPending}><X /> {block.kind === 'confirmar_dato' ? 'No' : 'Descartar'}</Button>
          </div>
          )
        : <p className={cn('mt-2 text-xs font-medium', status === 'aceptada' ? 'text-emerald-700' : 'text-muted-foreground')}>{status === 'aceptada' ? '✓ Aplicado' : 'Descartado'}</p>}
    </Card>
  )
}

function ContentBlock ({ data }: { data: Extract<UiBlock, { type: 'content' }>['data'] }) {
  return (
    <Card>
      <p className='text-muted-foreground mb-2 text-xs capitalize'>{data.contentType}{data.product !== null && ` · ${data.product}`}</p>
      <p className='whitespace-pre-wrap'>{data.body}</p>
      <Button size='sm' variant='outline' className='mt-3' onClick={() => { void navigator.clipboard.writeText(data.body).then(() => toast.success('Copiado')) }}><Copy /> Copiar</Button>
    </Card>
  )
}

export function IdeaCard ({ idea, compact = false }: { idea: Idea, compact?: boolean }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState(idea.status)
  const mark = useMutation<unknown, ApiError, Idea['status']>({
    mutationFn: s => copilotApi.setIdeaStatus(idea.publicId, s),
    onSuccess: (_, s) => { setStatus(s); void queryClient.invalidateQueries({ queryKey: copilotKeys.ideas }); void queryClient.invalidateQueries({ queryKey: memoryKey }); if (s === 'me_interesa') toast.success('Guardada como la idea que te interesa') },
    onError: e => toast.error(e.message)
  })

  return (
    <Card className={cn(status === 'me_interesa' && 'border-primary/50', status === 'descartada' && 'opacity-60')}>
      <div className='flex items-start justify-between gap-2'>
        <p className='font-medium'>{idea.title}</p>
        <span className='bg-muted shrink-0 rounded-full px-2 py-0.5 text-[11px]'>Inversión {idea.investmentLevel}</span>
      </div>
      <p className='mt-1'>{idea.what}</p>
      <dl className={cn('text-muted-foreground mt-2 grid gap-1 text-xs', compact && 'hidden sm:grid')}>
        <div><dt className='text-foreground inline font-medium'>A quién: </dt><dd className='inline'>{idea.who}</dd></div>
        <div><dt className='text-foreground inline font-medium'>Necesidad: </dt><dd className='inline'>{idea.need}</dd></div>
        <div><dt className='text-foreground inline font-medium'>Diferénciate: </dt><dd className='inline'>{idea.differentiation}</dd></div>
        <div><dt className='text-foreground inline font-medium'>Inversión: </dt><dd className='inline'>{idea.investmentNote}</dd></div>
        <div><dt className='text-foreground inline font-medium'>Competencia: </dt><dd className='inline'>{idea.competition}</dd></div>
        <div><dt className='text-foreground inline font-medium'>Precio de referencia: </dt><dd className='inline'>{idea.priceReference}</dd></div>
      </dl>
      {!compact && (
        <>
          <p className='mt-3 text-xs font-medium'>Cómo validarla sin arriesgar plata</p>
          <ol className='text-muted-foreground mt-1 list-decimal space-y-0.5 pl-4 text-xs'>{idea.validation.map(step => <li key={step}>{step}</li>)}</ol>
        </>
      )}
      <ul className='mt-3 grid gap-1'>
        {idea.assumptions.map(a => <li key={a} className='flex items-start gap-2 text-xs'><StatusPill status='supuesto' />{a}</li>)}
      </ul>
      <div className='mt-3 flex gap-2'>
        {status !== 'me_interesa'
          ? <Button size='sm' variant='outline' onClick={() => mark.mutate('me_interesa')} disabled={mark.isPending}><Heart /> Me interesa</Button>
          : <span className='text-primary inline-flex items-center gap-1 text-xs font-medium'><Heart className='size-3.5 fill-current' /> Te interesa</span>}
        {status !== 'descartada' && status !== 'me_interesa' && <Button size='sm' variant='ghost' onClick={() => mark.mutate('descartada')} disabled={mark.isPending}>Descartar</Button>}
      </div>
    </Card>
  )
}

const INSIGHT_ICON = { alerta: AlertTriangle, atencion: Info, oportunidad: Lightbulb }

export function MessageBlocks ({ blocks, conversationId, onSuggestion }: { blocks: UiBlock[], conversationId: string, onSuggestion: (text: string) => void }) {
  return (
    <div className='grid gap-2'>
      {blocks.map((block, i) => {
        switch (block.type) {
          case 'price': return <PriceBlock key={i} data={block.data} />
          case 'action': return <ActionBlock key={block.actionId} block={block} conversationId={conversationId} />
          case 'content': return <ContentBlock key={i} data={block.data} />
          case 'ideas': return <div key={i} className='grid gap-2'>{block.data.ideas.map(idea => <IdeaCard key={idea.publicId} idea={idea} compact />)}</div>
          case 'insights':
            return (
              <Card key={i}>
                <ul className='grid gap-2.5'>
                  {block.data.insights.map(insight => {
                    const Icon = INSIGHT_ICON[insight.severity]
                    return (
                      <li key={insight.id} className='flex gap-2'>
                        <Icon className={cn('mt-0.5 size-4 shrink-0', insight.severity === 'alerta' ? 'text-destructive' : insight.severity === 'atencion' ? 'text-amber-600' : 'text-primary')} />
                        <div>
                          <p className='font-medium'>{insight.title}</p>
                          {insight.action !== undefined && <Link to={insight.action.to} className='text-primary text-xs font-medium hover:underline'>{insight.action.label}</Link>}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </Card>
            )
          case 'research':
            return (
              <Card key={i}>
                <p className='font-medium'>Mercado: {block.data.title}</p>
                {block.data.stats !== null
                  ? <p className='text-muted-foreground mt-1 text-xs'>{block.data.stats.count} referencias comparables · mediana {formatCLP(block.data.stats.median)} · de {formatCLP(block.data.stats.min)} a {formatCLP(block.data.stats.max)}</p>
                  : <p className='text-muted-foreground mt-1 text-xs'>Aún sin referencias comparables.</p>}
                {block.data.simulated && <p className='mt-1 text-xs text-amber-700'>Incluye datos ficticios de prueba.</p>}
                <Link to={`/app/mercado?id=${block.data.researchId}`} className='text-primary mt-2 inline-flex items-center gap-1 text-xs font-medium hover:underline'>Abrir investigación <ArrowRight className='size-3' /></Link>
              </Card>
            )
          case 'suggestions':
            return (
              <div key={i} className='flex flex-wrap gap-1.5'>
                {block.items.map(item => (
                  <button key={item} onClick={() => onSuggestion(item)} className='bg-card hover:bg-accent rounded-full border px-3 py-1 text-xs transition-colors'>{item}</button>
                ))}
              </div>
            )
          default: return null
        }
      })}
    </div>
  )
}
