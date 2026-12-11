import { type ReactNode, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Loader2, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Badge } from '@/components/ui/badge'
import { STATUS_INFO, StatusPill } from '@/components/StatusPill'
import { REGIONS, type Business, type Fact, type FactStatus, type FactTopic, businessApi, businessKey, memoryKey, useBusiness } from '@/services/business'
import type { ApiError } from '@/services/http'
import { type Idea, copilotApi, copilotKeys } from '@/services/copilot'
import { IdeaCard } from '@/features/copilot/Blocks'
import { cn } from '@/lib/utils'

export function BusinessPage () {
  const { data: business, isPending } = useBusiness()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'ideas' ? 'ideas' : 'perfil'

  if (isPending) return <Skeleton className='h-96 rounded-2xl' />
  if (business === null || business === undefined) {
    return (
      <div className='rounded-2xl border border-dashed p-10 text-center'>
        <p className='font-medium'>Todavía no nos cuentas de tu emprendimiento</p>
        <Button asChild className='mt-4'><Link to='/bienvenida'>Comenzar</Link></Button>
      </div>
    )
  }

  return (
    <div className='grid gap-8'>
      <div>
        <div className='flex flex-wrap items-center gap-3'>
          <h1 className='text-3xl font-semibold tracking-tight'>{business.name}</h1>
          <Badge variant='soft'>{business.stage === 'idea' ? 'Idea en desarrollo' : 'Emprendimiento activo'}</Badge>
        </div>
        <p className='text-muted-foreground mt-2'>Tu perfil y todo lo que el copiloto sabe de tu negocio. Revisa y corrige lo que quieras.</p>
      </div>
      <div className='flex w-max gap-1 border-b'>
        {([['perfil', 'Perfil y memoria'], ['ideas', 'Ideas de negocio']] as const).map(([id, label]) => (
          <button key={id} onClick={() => setParams(id === 'perfil' ? {} : { tab: id }, { replace: true })}
            className={cn('relative px-3 py-2.5 text-sm', tab === id ? 'text-foreground font-medium' : 'text-muted-foreground hover:text-foreground')}>
            {label}
            {tab === id && <motion.span layoutId='business-tab' className='bg-primary absolute inset-x-2 -bottom-px h-0.5 rounded-full' />}
          </button>
        ))}
      </div>
      {tab === 'perfil'
        ? <><ProfileCard business={business} /><MemoryCard /></>
        : <IdeasSection />}
    </div>
  )
}

function IdeasSection () {
  const queryClient = useQueryClient()
  const { data: ideas, isPending } = useQuery({ queryKey: copilotKeys.ideas, queryFn: copilotApi.ideas })
  const generate = useMutation<Idea[], ApiError>({
    mutationFn: copilotApi.generateIdeas,
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: copilotKeys.ideas }); void queryClient.invalidateQueries({ queryKey: copilotKeys.usage }) },
    onError: e => toast.error(e.message)
  })
  const visible = (ideas ?? []).filter(i => i.status !== 'descartada')

  return (
    <section className='grid gap-4'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <p className='text-muted-foreground max-w-xl text-sm'>Ideas a partir de lo que sabes hacer, tu tiempo y tu presupuesto. Todo lo marcado como <StatusPill status='supuesto' /> hay que validarlo antes de invertir.</p>
        <Button onClick={() => generate.mutate()} disabled={generate.isPending}>{generate.isPending ? <Loader2 className='animate-spin' /> : <Sparkles />} {visible.length > 0 ? 'Más ideas' : 'Proponme ideas'}</Button>
      </div>
      {isPending && <Skeleton className='h-48 rounded-2xl' />}
      {!isPending && visible.length === 0 && <p className='text-muted-foreground rounded-2xl border border-dashed p-8 text-center text-sm'>Aún no tienes ideas guardadas.</p>}
      <div className='grid gap-3 lg:grid-cols-2'>{visible.map(idea => <IdeaCard key={idea.publicId} idea={idea} />)}</div>
    </section>
  )
}

function Field ({ label, children, className }: { label: string, children: ReactNode, className?: string }) {
  return <label className={cn('grid gap-1.5 text-sm font-medium', className)}>{label}{children}</label>
}

function ProfileCard ({ business }: { business: Business }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({
    name: business.name,
    category: business.category ?? '',
    description: business.description ?? '',
    targetCustomer: business.targetCustomer ?? '',
    comuna: business.comuna ?? '',
    region: business.region ?? '',
    stage: business.stage
  })
  const dirty = form.name !== business.name || form.category !== (business.category ?? '') || form.description !== (business.description ?? '') ||
    form.targetCustomer !== (business.targetCustomer ?? '') || form.comuna !== (business.comuna ?? '') || form.region !== (business.region ?? '') || form.stage !== business.stage

  const save = useMutation<Business, ApiError>({
    mutationFn: () => businessApi.update(form),
    onSuccess: (updated) => { queryClient.setQueryData(businessKey, updated); toast.success('Perfil actualizado') },
    onError: e => toast.error(e.fieldIssues[0]?.mensaje ?? e.message)
  })

  return (
    <section className='bg-card rounded-2xl border p-6'>
      <h2 className='font-semibold'>Perfil</h2>
      <div className='mt-5 grid gap-4 sm:grid-cols-2'>
        <Field label='Nombre'><Input value={form.name} maxLength={120} onChange={e => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label='Rubro'><Input value={form.category} maxLength={80} placeholder='Ej: Repostería' onChange={e => setForm({ ...form, category: e.target.value })} /></Field>
        <Field label='Qué vendes o quieres vender' className='sm:col-span-2'>
          <Textarea value={form.description} rows={3} maxLength={1000} onChange={e => setForm({ ...form, description: e.target.value })} />
        </Field>
        <Field label='A quién le vendes' className='sm:col-span-2'>
          <Textarea value={form.targetCustomer} rows={2} maxLength={500} onChange={e => setForm({ ...form, targetCustomer: e.target.value })} />
        </Field>
        <Field label='Comuna'><Input value={form.comuna} maxLength={80} onChange={e => setForm({ ...form, comuna: e.target.value })} /></Field>
        <Field label='Región'>
          <select value={form.region} onChange={e => setForm({ ...form, region: e.target.value })} className='border-input bg-card h-10 rounded-md border px-3 text-sm'>
            <option value=''>Sin región</option>
            {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </Field>
        <Field label='Etapa'>
          <select value={form.stage} onChange={e => setForm({ ...form, stage: e.target.value as 'idea' | 'activo' })} className='border-input bg-card h-10 rounded-md border px-3 text-sm'>
            <option value='idea'>Todavía es una idea</option>
            <option value='activo'>Ya estoy vendiendo</option>
          </select>
        </Field>
      </div>
      <div className='mt-5 flex justify-end'>
        <Button onClick={() => save.mutate()} disabled={!dirty || save.isPending}>
          {save.isPending && <Loader2 className='animate-spin' />} Guardar cambios
        </Button>
      </div>
    </section>
  )
}

const TOPIC_LABEL: Record<FactTopic, string> = {
  perfil: 'Perfil', habilidad: 'Habilidad', interes: 'Interés', recurso: 'Recurso', objetivo: 'Objetivo', preferencia: 'Preferencia',
  decision: 'Decisión', cliente: 'Cliente', producto: 'Producto', mercado: 'Mercado'
}

function MemoryCard () {
  const [filter, setFilter] = useState<FactStatus | 'todos'>('todos')
  const [adding, setAdding] = useState(false)
  const { data: facts, isPending } = useQuery<Fact[], ApiError>({ queryKey: memoryKey, queryFn: businessApi.memory })
  const counts = (facts ?? []).reduce<Record<string, number>>((acc, f) => ({ ...acc, [f.status]: (acc[f.status] ?? 0) + 1 }), {})
  const visible = (facts ?? []).filter(f => filter === 'todos' || f.status === filter)

  return (
    <section className='bg-card rounded-2xl border p-6'>
      <div className='flex flex-wrap items-start justify-between gap-4'>
        <div>
          <h2 className='font-semibold'>Lo que el copiloto sabe de ti</h2>
          <p className='text-muted-foreground mt-1 text-sm'>Nunca trata un supuesto como un dato confirmado. Confirma o corrige lo que veas.</p>
        </div>
        <Button variant='outline' size='sm' onClick={() => setAdding(v => !v)}><Plus /> Agregar dato</Button>
      </div>

      <div className='mt-5 flex flex-wrap gap-2'>
        {(['todos', 'confirmado', 'supuesto', 'inferido', 'investigado'] as const).map(status => (
          <button key={status} onClick={() => setFilter(status)}
            className={cn('rounded-full border px-3 py-1 text-xs transition-colors', filter === status ? 'bg-foreground text-background' : 'hover:bg-muted')}>
            {status === 'todos' ? 'Todos' : STATUS_INFO[status].label} · {status === 'todos' ? facts?.length ?? 0 : counts[status] ?? 0}
          </button>
        ))}
      </div>

      <AnimatePresence>{adding && <NewFactForm onDone={() => setAdding(false)} />}</AnimatePresence>

      <ul className='mt-4 divide-y'>
        {isPending && Array.from({ length: 3 }, (_, i) => <li key={i} className='py-3'><Skeleton className='h-10' /></li>)}
        <AnimatePresence initial={false}>
          {visible.map(fact => <FactRow key={fact.publicId} fact={fact} />)}
        </AnimatePresence>
        {!isPending && visible.length === 0 && <li className='text-muted-foreground py-8 text-center text-sm'>No hay datos en esta categoría.</li>}
      </ul>
    </section>
  )
}

function FactRow ({ fact }: { fact: Fact }) {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(fact.value)
  const refresh = () => queryClient.invalidateQueries({ queryKey: memoryKey })

  const update = useMutation<Fact, ApiError, { value?: string, confirm?: boolean }>({
    mutationFn: body => businessApi.updateFact(fact.publicId, body),
    onSuccess: () => { setEditing(false); void refresh() },
    onError: e => toast.error(e.fieldIssues[0]?.mensaje ?? e.message)
  })
  const remove = useMutation<unknown, ApiError>({
    mutationFn: () => businessApi.deleteFact(fact.publicId),
    onSuccess: () => { toast('Dato eliminado'); void refresh() },
    onError: e => toast.error(e.message)
  })

  return (
    <motion.li layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }} className='group flex flex-wrap items-start gap-3 py-3.5'>
      <div className='min-w-0 flex-1'>
        <div className='flex flex-wrap items-center gap-2'>
          <p className='text-muted-foreground text-xs'>{TOPIC_LABEL[fact.topic]} · {fact.label}</p>
          <StatusPill status={fact.status} />
        </div>
        {editing
          ? (
            <div className='mt-2 flex gap-2'>
              <Textarea value={value} onChange={e => setValue(e.target.value)} rows={2} maxLength={1000} autoFocus />
              <div className='flex flex-col gap-1'>
                <Button size='icon' onClick={() => update.mutate({ value })} disabled={update.isPending} aria-label='Guardar'><Check /></Button>
                <Button size='icon' variant='ghost' onClick={() => { setEditing(false); setValue(fact.value) }} aria-label='Cancelar'><X /></Button>
              </div>
            </div>
            )
          : <p className='mt-1 text-sm'>{fact.value}</p>}
      </div>
      {!editing && (
        <div className='flex items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100'>
          {fact.status !== 'confirmado' && (
            <Button size='sm' variant='outline' onClick={() => update.mutate({ confirm: true })} disabled={update.isPending}><Check /> Es correcto</Button>
          )}
          <Button size='icon' variant='ghost' onClick={() => setEditing(true)} aria-label='Corregir'><Pencil /></Button>
          <Button size='icon' variant='ghost' onClick={() => remove.mutate()} disabled={remove.isPending} aria-label='Eliminar'><Trash2 /></Button>
        </div>
      )}
    </motion.li>
  )
}

function NewFactForm ({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient()
  const [topic, setTopic] = useState<FactTopic>('objetivo')
  const [label, setLabel] = useState('')
  const [value, setValue] = useState('')
  const create = useMutation<Fact, ApiError>({
    mutationFn: () => businessApi.createFact({ topic, label, value }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: memoryKey }); toast.success('Dato guardado'); onDone() },
    onError: e => toast.error(e.fieldIssues[0]?.mensaje ?? e.message)
  })

  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className='overflow-hidden'>
      <div className='bg-muted/40 mt-4 grid gap-3 rounded-xl border p-4 sm:grid-cols-[160px_1fr]'>
        <select value={topic} onChange={e => setTopic(e.target.value as FactTopic)} className='border-input bg-card h-10 rounded-md border px-3 text-sm'>
          {Object.entries(TOPIC_LABEL).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
        <Input value={label} onChange={e => setLabel(e.target.value)} maxLength={120} placeholder='¿Qué dato es? Ej: Meta de ventas' />
        <Textarea value={value} onChange={e => setValue(e.target.value)} rows={2} maxLength={1000} placeholder='Ej: Vender 30 tortas al mes antes de diciembre' className='sm:col-span-2' />
        <div className='flex justify-end gap-2 sm:col-span-2'>
          <Button variant='ghost' onClick={onDone}>Cancelar</Button>
          <Button onClick={() => create.mutate()} disabled={create.isPending || label.trim().length < 2 || value.trim() === ''}>Guardar</Button>
        </div>
      </div>
    </motion.div>
  )
}
