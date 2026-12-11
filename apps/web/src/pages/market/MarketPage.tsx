import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, ExternalLink, FlaskConical, Loader2, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { NumberInput } from '@/components/form/NumberInput'
import { catalogApi, keys } from '@/services/catalog'
import { type RefInput, type Research, growthApi, growthKeys } from '@/services/growth'
import type { ApiError } from '@/services/http'
import { cn, formatCLP } from '@/lib/utils'

const ATTRIBUTES: Array<{ key: string, label: string, placeholder: string }> = [
  { key: 'tamano', label: 'Tamaño', placeholder: 'Ej: 180 g' },
  { key: 'material', label: 'Material', placeholder: 'Ej: cera de soya' },
  { key: 'calidad', label: 'Calidad', placeholder: 'Ej: artesanal' },
  { key: 'personalizacion', label: 'Personalización', placeholder: 'Ej: con nombre' },
  { key: 'presentacion', label: 'Presentación', placeholder: 'Ej: frasco de vidrio' },
  { key: 'ubicacion', label: 'Ubicación', placeholder: 'Ej: Santiago' }
]

export function MarketPage () {
  const [params, setParams] = useSearchParams()
  const selected = params.get('id')
  const [creating, setCreating] = useState(false)
  const { data: list, isPending } = useQuery({ queryKey: growthKeys.research, queryFn: growthApi.research })

  return (
    <div className='grid gap-6'>
      <div className='flex flex-wrap items-end justify-between gap-3'>
        <div>
          <h1 className='text-3xl font-semibold tracking-tight'>Investigación de mercado</h1>
          <p className='text-muted-foreground mt-1'>Compara tu precio con precios publicados de productos <strong>equivalentes</strong>, siempre con fuente y fecha.</p>
        </div>
        <Button onClick={() => setCreating(v => !v)}><Plus /> Nueva investigación</Button>
      </div>

      <AnimatePresence>{creating && <NewResearch onCreated={(id) => { setCreating(false); setParams({ id }) }} />}</AnimatePresence>

      <div className='grid gap-6 lg:grid-cols-[260px_1fr]'>
        <aside className='grid content-start gap-1'>
          {isPending && <Skeleton className='h-24 rounded-xl' />}
          {!isPending && list?.length === 0 && !creating && <p className='text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm'>Aún no tienes investigaciones.</p>}
          {list?.map(r => (
            <button key={r.publicId} onClick={() => setParams({ id: r.publicId })} className={cn('rounded-xl border px-3 py-2.5 text-left text-sm transition-colors', selected === r.publicId ? 'border-primary bg-accent' : 'bg-card hover:bg-muted')}>
              <p className='font-medium'>{r.title}</p>
              <p className='text-muted-foreground text-xs'>{r.refCount} referencias{r.product !== null && ` · ${r.product}`}</p>
            </button>
          ))}
        </aside>
        <section>
          {selected !== null ? <ResearchDetail key={selected} id={selected} onDeleted={() => setParams({})} /> : <p className='text-muted-foreground text-sm'>Elige o crea una investigación.</p>}
        </section>
      </div>
    </div>
  )
}

function NewResearch ({ onCreated }: { onCreated: (id: string) => void }) {
  const queryClient = useQueryClient()
  const { data: products = [] } = useQuery({ queryKey: keys.products, queryFn: catalogApi.products })
  const [title, setTitle] = useState('')
  const [productId, setProductId] = useState('')
  const [attributes, setAttributes] = useState<Record<string, string>>({})
  const create = useMutation<Research, ApiError>({
    mutationFn: () => growthApi.createResearch({ title, productId: productId === '' ? null : productId, attributes: Object.fromEntries(Object.entries(attributes).map(([k, v]) => [k, v.trim() === '' ? null : v])) }),
    onSuccess: (r) => { void queryClient.invalidateQueries({ queryKey: growthKeys.research }); onCreated(r.publicId) },
    onError: e => toast.error(e.fieldIssues[0]?.mensaje ?? e.message)
  })

  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className='overflow-hidden'>
      <div className='bg-card grid gap-4 rounded-2xl border p-5'>
        <div className='grid gap-4 sm:grid-cols-2'>
          <div className='grid gap-2'><Label>¿Qué producto investigas?</Label><Input value={title} onChange={e => setTitle(e.target.value)} maxLength={160} placeholder='Ej: Vela de soya 180 g' /></div>
          <div className='grid gap-2'>
            <Label>Compararlo con mi producto</Label>
            <select value={productId} onChange={(e) => { setProductId(e.target.value); const p = products.find(x => x.publicId === e.target.value); if (p !== undefined && title === '') setTitle(p.name) }} className='border-input bg-card h-10 rounded-md border px-3 text-sm'>
              <option value=''>Ninguno</option>
              {products.map(p => <option key={p.publicId} value={p.publicId}>{p.name}</option>)}
            </select>
          </div>
        </div>
        <div>
          <p className='text-sm font-medium'>Características para comparar</p>
          <p className='text-muted-foreground text-xs'>Así evitamos comparar productos distintos como si fueran iguales.</p>
          <div className='mt-3 grid gap-3 sm:grid-cols-3'>
            {ATTRIBUTES.map(a => <Input key={a.key} value={attributes[a.key] ?? ''} onChange={e => setAttributes({ ...attributes, [a.key]: e.target.value })} placeholder={`${a.label}: ${a.placeholder.replace('Ej: ', '')}`} maxLength={80} aria-label={a.label} />)}
          </div>
        </div>
        <Button className='justify-self-end' onClick={() => create.mutate()} disabled={create.isPending || title.trim().length < 2}>{create.isPending && <Loader2 className='animate-spin' />} Crear</Button>
      </div>
    </motion.div>
  )
}

function RangeBar ({ research }: { research: Research }) {
  const s = research.stats.published
  if (s === null) return null
  const own = research.product
  const marks = [
    ...(own?.currentPrice !== null && own?.currentPrice !== undefined ? [{ label: 'Tu precio', value: own.currentPrice, tone: 'bg-primary' }] : []),
    ...(own?.suggestedPrice !== null && own?.suggestedPrice !== undefined ? [{ label: 'Sugerido', value: own.suggestedPrice, tone: 'bg-brand-2' }] : [])
  ]
  const lo = Math.min(s.min, ...marks.map(m => m.value)) * 0.95
  const hi = Math.max(s.max, ...marks.map(m => m.value)) * 1.05
  const pos = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`
  return (
    <div className='relative mx-2 mt-8 mb-14 h-2 rounded-full bg-gradient-to-r from-emerald-200 via-amber-200 to-rose-200'>
      <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} className='absolute inset-y-0 origin-left rounded-full bg-slate-400/40' style={{ left: pos(s.min), right: `calc(100% - ${pos(s.max)})` }} />
      <span className='absolute top-1/2 h-4 w-0.5 -translate-y-1/2 bg-slate-700' style={{ left: pos(s.median) }} title='Mediana' />
      <span className='text-muted-foreground absolute -top-6 -translate-x-1/2 text-[11px]' style={{ left: pos(s.median) }}>mediana</span>
      {marks.map((m, i) => (
        <motion.div key={m.label} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.1 }} className='absolute top-4 -translate-x-1/2 text-center' style={{ left: pos(m.value) }}>
          <span className={cn('mx-auto block h-2.5 w-0.5', m.tone)} />
          <span className={cn('rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-white', m.tone)}>{m.label} {formatCLP(m.value)}</span>
        </motion.div>
      ))}
    </div>
  )
}

function ResearchDetail ({ id, onDeleted }: { id: string, onDeleted: () => void }) {
  const queryClient = useQueryClient()
  const { data: research, isPending } = useQuery({ queryKey: growthKeys.researchOne(id), queryFn: () => growthApi.researchOne(id) })
  const [adding, setAdding] = useState(false)
  const setData = (r: Research) => { queryClient.setQueryData(growthKeys.researchOne(id), r); void queryClient.invalidateQueries({ queryKey: growthKeys.research }) }

  const search = useMutation<Awaited<ReturnType<typeof growthApi.search>>, ApiError>({
    mutationFn: () => growthApi.search(id),
    onSuccess: (res) => { setData(res.research); toast.success(res.added === 0 ? 'No se encontraron referencias.' : `${res.added} referencias agregadas${res.fromCache ? ' (desde caché)' : ''}`) },
    onError: e => toast.error(e.message, e.code === 'requiere_plan' || e.code === 'limite_plan' ? { action: { label: 'Ver planes', onClick: () => { window.location.href = '/app/suscripcion' } } } : undefined)
  })
  const toggle = useMutation<Research, ApiError, { refId: string, isComparable: boolean, reason?: string | null }>({
    mutationFn: ({ refId, ...body }) => growthApi.updateRef(id, refId, body), onSuccess: setData, onError: e => toast.error(e.message)
  })
  const removeRef = useMutation<Research, ApiError, string>({ mutationFn: refId => growthApi.removeRef(id, refId), onSuccess: setData })
  const remove = useMutation({ mutationFn: () => growthApi.deleteResearch(id), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: growthKeys.research }); onDeleted() } })

  if (isPending || research === undefined) return <Skeleton className='h-80 rounded-2xl' />
  const s = research.stats.published
  const attrs = Object.entries(research.attributes).filter(([, v]) => v !== null && v !== '')

  return (
    <div className='grid gap-5'>
      <div className='bg-card rounded-2xl border p-5'>
        <div className='flex flex-wrap items-start gap-3'>
          <div className='flex-1'>
            <h2 className='text-xl font-semibold'>{research.title}</h2>
            {attrs.length > 0 && <p className='text-muted-foreground mt-1 text-xs'>{attrs.map(([k, v]) => `${ATTRIBUTES.find(a => a.key === k)?.label ?? k}: ${v}`).join(' · ')}</p>}
          </div>
          <Button variant='outline' size='sm' onClick={() => search.mutate()} disabled={search.isPending}>{search.isPending ? <Loader2 className='animate-spin' /> : <Search />} Buscar referencias</Button>
          <Button variant='ghost' size='icon' onClick={() => { if (confirm('¿Eliminar esta investigación?')) remove.mutate() }} aria-label='Eliminar investigación'><Trash2 /></Button>
        </div>

        {research.hasSimulatedData && (
          <p className='mt-4 flex gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900'><FlaskConical className='mt-0.5 size-3.5 shrink-0' /> Incluye <strong>datos ficticios de prueba</strong> de la búsqueda simulada (modo local). No los uses para decidir.</p>
        )}

        {s !== null
          ? (
            <>
              <div className='mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5'>
                {[['Mínimo', s.min], ['Mediana', s.median], ['Promedio', s.mean], ['Máximo', s.max]].map(([label, value]) => (
                  <div key={label} className='bg-muted/50 rounded-xl p-3'><p className='text-muted-foreground text-xs'>{label}</p><p className='font-semibold'>{formatCLP(value as number)}</p></div>
                ))}
                <div className='bg-muted/50 rounded-xl p-3'><p className='text-muted-foreground text-xs'>Referencias</p><p className='font-semibold'>{s.count}</p></div>
              </div>
              <RangeBar research={research} />
              <p className='text-muted-foreground text-xs'>Precios <strong>publicados</strong> de productos comparables (no necesariamente vendidos). {research.stats.excluded > 0 && `${research.stats.excluded} referencia(s) excluida(s) por no ser comparables.`}{research.stats.sold !== null && ` Precios efectivamente vendidos: ${research.stats.sold.count}, mediana ${formatCLP(research.stats.sold.median)}.`}</p>
            </>
            )
          : <p className='text-muted-foreground mt-4 text-sm'>Agrega al menos una referencia comparable para ver estadísticas.</p>}
        {research.product !== null && research.product.currentPrice === null && <p className='mt-3 text-xs'>Tu producto aún no tiene precio. <Link to={`/app/costos?producto=${research.product.publicId}`} className='text-primary font-medium hover:underline'>Calcúlalo</Link></p>}
      </div>

      <div className='bg-card rounded-2xl border'>
        <div className='flex items-center justify-between border-b px-5 py-3'>
          <h3 className='font-medium'>Referencias</h3>
          <Button size='sm' variant='outline' onClick={() => setAdding(v => !v)}><Plus /> Agregar a mano</Button>
        </div>
        <AnimatePresence>{adding && <RefForm id={id} onDone={(r) => { setAdding(false); if (r !== undefined) setData(r) }} />}</AnimatePresence>
        <ul className='divide-y'>
          {research.refs.length === 0 && <li className='text-muted-foreground px-5 py-8 text-center text-sm'>Sin referencias. Agrega precios que veas en Instagram, ferias o tiendas, con su fuente.</li>}
          {research.refs.map(ref => (
            <li key={ref.publicId} className={cn('group flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm', !ref.isComparable && 'opacity-60')}>
              <div className='min-w-0 flex-1'>
                <p className='font-medium'>{ref.title}</p>
                <p className='text-muted-foreground text-xs'>
                  {ref.sourceName} · {new Date(`${ref.observedAt}T12:00:00`).toLocaleDateString('es-CL')} · {ref.priceType}
                  {ref.origin === 'busqueda_simulada' && <span className='ml-1 rounded bg-amber-100 px-1 text-amber-800'>ficticio</span>}
                  {ref.url !== null && <a href={ref.url} target='_blank' rel='noopener noreferrer' className='ml-1 inline-flex items-center gap-0.5 hover:underline'>ver <ExternalLink className='size-3' /></a>}
                </p>
                {!ref.isComparable && ref.reason !== null && <p className='text-xs text-amber-800'>No comparable: {ref.reason}</p>}
              </div>
              <p className='font-semibold'>{formatCLP(ref.price)}</p>
              <label className='flex items-center gap-1.5 text-xs'>
                <input type='checkbox' checked={ref.isComparable} className='accent-primary'
                  onChange={(e) => {
                    if (e.target.checked) toggle.mutate({ refId: ref.publicId, isComparable: true })
                    else { const reason = prompt('¿Por qué no es comparable? (tamaño, material, presentación…)'); if (reason !== null && reason.trim() !== '') toggle.mutate({ refId: ref.publicId, isComparable: false, reason }) }
                  }} />
                Comparable
              </label>
              <Button size='icon' variant='ghost' className='opacity-0 group-hover:opacity-100' onClick={() => removeRef.mutate(ref.publicId)} aria-label='Quitar referencia'><Trash2 /></Button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function RefForm ({ id, onDone }: { id: string, onDone: (r?: Research) => void }) {
  const [form, setForm] = useState<RefInput>({ title: '', price: 0, priceType: 'publicado', sourceName: '', url: '', isComparable: true, reason: '' })
  const add = useMutation<Research, ApiError>({
    mutationFn: () => growthApi.addRef(id, { ...form, url: form.url === '' ? null : form.url, reason: form.isComparable ? null : form.reason }),
    onSuccess: r => { toast.success('Referencia agregada'); onDone(r) },
    onError: e => toast.error(e.fieldIssues[0]?.mensaje ?? e.message)
  })
  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className='overflow-hidden border-b'>
      <div className='bg-muted/30 grid gap-3 p-5 sm:grid-cols-2'>
        <Input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder='Producto (ej: Vela soya 180 g, Tienda X)' maxLength={200} className='sm:col-span-2' />
        <NumberInput money value={form.price || null} onChange={v => setForm({ ...form, price: v ?? 0 })} placeholder='Precio' />
        <Input value={form.sourceName} onChange={e => setForm({ ...form, sourceName: e.target.value })} placeholder='Fuente (Instagram, feria, tienda…)' maxLength={120} />
        <Input value={form.url ?? ''} onChange={e => setForm({ ...form, url: e.target.value })} placeholder='Enlace (opcional)' maxLength={500} />
        <div className='bg-muted grid grid-cols-2 rounded-lg p-1 text-sm'>
          {(['publicado', 'vendido'] as const).map(t => <button key={t} onClick={() => setForm({ ...form, priceType: t })} className={cn('rounded-md py-1.5 capitalize', form.priceType === t ? 'bg-card shadow-xs' : 'text-muted-foreground')}>Precio {t}</button>)}
        </div>
        <label className='flex items-center gap-2 text-sm'><input type='checkbox' checked={form.isComparable} onChange={e => setForm({ ...form, isComparable: e.target.checked })} className='accent-primary' /> Es comparable con mi producto</label>
        {!form.isComparable && <Input value={form.reason ?? ''} onChange={e => setForm({ ...form, reason: e.target.value })} placeholder='¿Por qué no es comparable?' maxLength={300} />}
        <p className='text-muted-foreground flex items-center gap-1 text-xs sm:col-span-2'><AlertTriangle className='size-3' /> Un precio publicado no garantiza que se venda a ese precio.</p>
        <div className='flex justify-end gap-2 sm:col-span-2'>
          <Button variant='ghost' onClick={() => onDone()}>Cancelar</Button>
          <Button onClick={() => add.mutate()} disabled={add.isPending || form.title.trim().length < 2 || form.price <= 0 || form.sourceName.trim().length < 2}>Agregar</Button>
        </div>
      </div>
    </motion.div>
  )
}
