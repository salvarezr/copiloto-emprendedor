import { useEffect, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Check, History, Loader2, Package, TrendingDown } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { homeKey } from '@/pages/app/HomeInsights'
import { useBusiness } from '@/services/business'
import { type DiscountSimulation, type PriceKey, type PriceLevel, type ProductPricing, catalogApi, keys } from '@/services/catalog'
import type { ApiError } from '@/services/http'
import { cn, formatCLP } from '@/lib/utils'
import { CostBar } from './CostBar'

const LEVELS: Array<{ key: PriceKey, title: string, hint: string }> = [
  { key: 'minimo', title: 'Para no perder', hint: 'Cubre tus costos, pero no ganas nada.' },
  { key: 'objetivo', title: 'Precio sugerido', hint: 'Con tu margen objetivo.' },
  { key: 'premium', title: 'Premium', hint: 'Si tu producto se diferencia o es personalizado.' }
]

export function CalculatorTab () {
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const { data: business } = useBusiness()
  const { data: products, isPending: loadingProducts } = useQuery({ queryKey: keys.products, queryFn: catalogApi.products })
  const { data: channels = [] } = useQuery({ queryKey: keys.channels, queryFn: catalogApi.channels })

  const productId = params.get('producto') ?? products?.[0]?.publicId ?? ''
  const [channelId, setChannelId] = useState<string>('')
  const [target, setTarget] = useState<number | null>(null)
  const [premium, setPremium] = useState<number | null>(null)

  useEffect(() => {
    if (business !== null && business !== undefined) {
      setTarget(t => t ?? business.targetMarginPct)
      setPremium(p => p ?? business.premiumMarginPct)
    }
  }, [business])

  const body = { productId, channelId: channelId === '' ? undefined : channelId, targetMarginPct: target ?? undefined, premiumMarginPct: premium ?? undefined }
  const pricing = useQuery<ProductPricing, ApiError>({
    queryKey: ['pricing', body], queryFn: () => catalogApi.calculate(body), enabled: productId !== '' && target !== null, placeholderData: keepPreviousData
  })
  const history = useQuery({ queryKey: ['pricing-history', productId], queryFn: () => catalogApi.history(productId), enabled: productId !== '' })

  const adopt = useMutation<unknown, ApiError, PriceKey>({
    mutationFn: apply => catalogApi.save({ ...body, apply }),
    onSuccess: () => {
      toast.success('Precio actualizado en tu producto')
      void queryClient.invalidateQueries({ queryKey: ['pricing'] })
      void queryClient.invalidateQueries({ queryKey: ['pricing-history', productId] })
      void queryClient.invalidateQueries({ queryKey: keys.products })
      void queryClient.invalidateQueries({ queryKey: homeKey })
    },
    onError: e => toast.error(e.message)
  })

  if (loadingProducts) return <Skeleton className='h-96 rounded-2xl' />
  if ((products?.length ?? 0) === 0) {
    return (
      <div className='flex flex-col items-center rounded-2xl border border-dashed px-6 py-14 text-center'>
        <Package className='text-muted-foreground size-6' />
        <p className='mt-3 font-medium'>Primero agrega un producto</p>
        <Button asChild className='mt-4'><Link to='/app/productos?nuevo=1'>Agregar producto</Link></Button>
      </div>
    )
  }

  const data = pricing.data
  return (
    <div className='grid gap-6'>
      {/* Controles */}
      <div className='bg-card grid gap-4 rounded-2xl border p-5 sm:grid-cols-2 lg:grid-cols-4'>
        <div className='grid gap-2 sm:col-span-2'>
          <Label>Producto</Label>
          <select value={productId} onChange={e => { const next = new URLSearchParams(params); next.set('producto', e.target.value); setParams(next, { replace: true }) }} className='border-input bg-card h-10 rounded-md border px-3 text-sm'>
            {products?.map(p => <option key={p.publicId} value={p.publicId}>{p.name}</option>)}
          </select>
        </div>
        <div className='grid gap-2 sm:col-span-2'>
          <Label>¿Dónde lo vendes?</Label>
          <select value={channelId} onChange={e => setChannelId(e.target.value)} className='border-input bg-card h-10 rounded-md border px-3 text-sm'>
            <option value=''>Canal por defecto</option>
            <option value='ninguno'>Venta directa (sin comisión)</option>
            {channels.map(c => <option key={c.publicId} value={c.publicId}>{c.name} ({c.commissionPct}%{c.fixedFee > 0 ? ` + ${formatCLP(c.fixedFee)}` : ''})</option>)}
          </select>
        </div>
        <MarginSlider label='Margen objetivo' value={target} onChange={setTarget} />
        <MarginSlider label='Margen premium' value={premium} onChange={setPremium} />
      </div>

      {pricing.isPending && <Skeleton className='h-72 rounded-2xl' />}
      {pricing.error !== null && <p className='text-destructive text-sm'>{pricing.error.message}</p>}

      {data !== undefined && (
        <>
          <div className='grid gap-6 lg:grid-cols-[1fr_1.4fr]'>
            {/* Costo */}
            <section className='bg-card rounded-2xl border p-5'>
              <p className='text-muted-foreground text-sm'>Te cuesta hacer cada unidad</p>
              <motion.p key={data.result.unitCost} initial={{ opacity: 0.4, y: 4 }} animate={{ opacity: 1, y: 0 }} className='mt-1 text-4xl font-semibold tracking-tight'>
                {formatCLP(data.result.unitCost)}
              </motion.p>
              <CostBar breakdown={data.result.breakdown} legend className='mt-5' />
              <p className='text-muted-foreground mt-4 text-xs'>Una tanda completa te cuesta {formatCLP(data.result.batchCost)}.</p>
            </section>

            {/* Precios */}
            <section className='grid gap-3 sm:grid-cols-3'>
              {LEVELS.map(({ key, title, hint }, i) => (
                <PriceCard key={key} level={data.result.prices[key]} title={title} hint={hint} index={i}
                  current={data.product.currentPrice} onAdopt={() => adopt.mutate(key)} adopting={adopt.isPending && adopt.variables === key} />
              ))}
            </section>
          </div>

          {data.channel !== null && <p className='text-muted-foreground -mt-2 text-xs'>Incluye la comisión de {data.channel.name} ({data.channel.commissionPct}%{data.channel.fixedFee > 0 ? ` + ${formatCLP(data.channel.fixedFee)} por venta` : ''}).{business?.vatMode === 'con_iva' && ' Precios con IVA incluido.'}</p>}

          <AnimatePresence>
            {data.result.warnings.length > 0 && (
              <motion.ul initial={{ opacity: 0 }} animate={{ opacity: 1 }} className='grid gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4'>
                {data.result.warnings.map(w => (
                  <li key={w.code} className='flex gap-2 text-sm text-amber-900'>
                    <AlertTriangle className='mt-0.5 size-4 shrink-0' />
                    <span>{w.message}{(w.code === 'sin_valor_hora' || w.code === 'sin_unidades_mes') && <> <Link to='/app/costos?tab=configuracion' className='font-medium underline'>Completar</Link></>}</span>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>

          {data.current !== null && (
            <section className='bg-card rounded-2xl border p-5'>
              <p className='font-medium'>Tu precio actual: {formatCLP(data.current.price)}</p>
              <p className={cn('mt-1 text-sm', data.current.profit < 0 ? 'text-destructive' : 'text-muted-foreground')}>
                {data.current.profit < 0
                  ? `Pierdes ${formatCLP(-data.current.profit)} por unidad.`
                  : `Ganas ${formatCLP(data.current.profit)} por unidad (margen ${data.current.marginPct}%).`}
                {data.current.channelFee > 0 && ` La comisión del canal se lleva ${formatCLP(data.current.channelFee)}.`}
              </p>
            </section>
          )}

          <DiscountSimulator productId={productId} channelId={body.channelId} defaultPrice={data.product.currentPrice ?? (data.result.prices.objetivo.feasible ? data.result.prices.objetivo.price : data.result.prices.minimo.price)} />

          {(history.data?.length ?? 0) > 0 && (
            <section className='bg-card rounded-2xl border p-5'>
              <h3 className='flex items-center gap-2 font-medium'><History className='size-4' /> Historial de cálculos</h3>
              <ul className='mt-3 divide-y text-sm'>
                {history.data?.map(h => (
                  <li key={h.publicId} className='flex flex-wrap items-center gap-x-4 gap-y-1 py-2'>
                    <span className='text-muted-foreground w-28'>{new Date(h.createdAt).toLocaleDateString('es-CL')}</span>
                    <span>Costo {formatCLP(h.unitCost)}</span>
                    <span>Sugerido {formatCLP(h.targetPrice)}</span>
                    {h.chosenPrice !== null && <span className='font-medium'>Elegiste {formatCLP(h.chosenPrice)}</span>}
                    {h.createdBy === 'copiloto' && <span className='bg-accent text-accent-foreground rounded-full px-2 text-xs'>vía copiloto</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}

function MarginSlider ({ label, value, onChange }: { label: string, value: number | null, onChange: (v: number) => void }) {
  return (
    <div className='grid gap-2'>
      <div className='flex justify-between'><Label>{label}</Label><span className='text-sm font-medium'>{value ?? '—'}%</span></div>
      <input type='range' min={0} max={80} step={1} value={value ?? 40} onChange={e => onChange(Number(e.target.value))} className='accent-primary' aria-label={label} />
    </div>
  )
}

function PriceCard ({ level, title, hint, index, current, onAdopt, adopting }: { level: PriceLevel, title: string, hint: string, index: number, current: number | null, onAdopt: () => void, adopting: boolean }) {
  const isCurrent = level.feasible && current === level.price
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.07 }}
      className={cn('flex flex-col rounded-2xl border p-4', level.key === 'objetivo' ? 'border-primary/40 bg-accent/40 ring-primary/10 ring-4' : 'bg-card')}
    >
      <p className='text-sm font-medium'>{title}</p>
      <p className='text-muted-foreground text-xs'>{hint}</p>
      {level.feasible
        ? (
          <>
            <motion.p key={level.price} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} className='mt-3 text-2xl font-semibold tracking-tight'>{formatCLP(level.price)}</motion.p>
            <p className='text-muted-foreground mt-1 text-xs'>Ganas {formatCLP(level.profit)} por unidad · margen {level.marginPct}%</p>
            <Button size='sm' variant={isCurrent ? 'secondary' : level.key === 'objetivo' ? 'default' : 'outline'} className='mt-4' onClick={onAdopt} disabled={isCurrent || adopting}>
              {adopting ? <Loader2 className='animate-spin' /> : isCurrent ? <Check /> : null}
              {isCurrent ? 'Es tu precio' : 'Usar este precio'}
            </Button>
          </>
          )
        : <p className='text-muted-foreground mt-3 text-sm'>No alcanzable con este canal.</p>}
    </motion.div>
  )
}

function DiscountSimulator ({ productId, channelId, defaultPrice }: { productId: string, channelId?: string, defaultPrice: number }) {
  const [price, setPrice] = useState(defaultPrice)
  const [discount, setDiscount] = useState(10)
  useEffect(() => { setPrice(defaultPrice) }, [defaultPrice, productId])
  const sim = useQuery<DiscountSimulation, ApiError>({
    queryKey: ['simulate', productId, channelId, price, discount],
    queryFn: () => catalogApi.simulate({ productId, channelId, price, discountPct: discount }),
    enabled: price > 0,
    placeholderData: keepPreviousData
  })
  const s = sim.data

  return (
    <section className='bg-card rounded-2xl border p-5'>
      <h3 className='flex items-center gap-2 font-medium'><TrendingDown className='size-4' /> ¿Y si hago un descuento?</h3>
      <div className='mt-4 grid gap-6 lg:grid-cols-[1fr_1.4fr]'>
        <div className='grid gap-4'>
          <div className='grid gap-2'>
            <div className='flex justify-between'><Label>Descuento</Label><span className='text-sm font-medium'>{discount}%</span></div>
            <input type='range' min={0} max={50} value={discount} onChange={e => setDiscount(Number(e.target.value))} className='accent-primary' aria-label='Descuento' />
          </div>
          <p className='text-muted-foreground text-xs'>Sobre un precio de {formatCLP(price)}.</p>
        </div>
        {s !== undefined && (
          <div className='grid grid-cols-3 gap-3 text-sm'>
            <div><p className='text-muted-foreground text-xs'>Nuevo precio</p><p className='text-lg font-semibold'>{formatCLP(s.discounted.price)}</p></div>
            <div>
              <p className='text-muted-foreground text-xs'>Ganas por unidad</p>
              <p className={cn('text-lg font-semibold', s.discounted.profit < 0 && 'text-destructive')}>{formatCLP(s.discounted.profit)}</p>
              <p className='text-muted-foreground text-xs'>antes {formatCLP(s.original.profit)}</p>
            </div>
            <div>
              <p className='text-muted-foreground text-xs'>Para ganar lo mismo</p>
              <p className='text-lg font-semibold'>{s.extraSalesNeededPct === null ? '—' : `+${Math.round(s.extraSalesNeededPct)}%`}</p>
              <p className='text-muted-foreground text-xs'>{s.extraSalesNeededPct === null ? 'Con este descuento pierdes' : 'más ventas'}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
