import { type ReactNode, useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { motion } from 'motion/react'
import { AlertTriangle, FlaskConical, Loader2, RefreshCw, Save, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { NumberInput } from '@/components/form/NumberInput'
import { api, type ApiError } from '@/services/http'
import { cn, formatCLP } from '@/lib/utils'

// ---------- Tipos y API del panel ----------

interface Metrics {
  users: { total: number, active30: number, new30: number }
  subscriptions: { paying: number, trials: number, unpaid: number, canceled30: number, byPlan: Array<{ code: string, name: string, status: string, count: number, priceClp: number }> }
  revenue: { mrrGross: number, mrrNet: number, collected30: number, payments30: number }
  conversionPct: number
  churnPct: number
  ai: { credits30: number, costUsd30: number, costClp30: number, avgCostClpPerActiveUser: number, simulated: boolean, daily: Array<{ day: string, costUsd: number, calls: number }>, byOperation: Array<{ operation: string, model: string, calls: number, inputTokens: number, outputTokens: number, costUsd: number }> }
  margin: { paymentFees: number, aiCostClp: number, estimated: number, pct: number | null, aiShareOfRevenuePct: number | null, alertPct: number }
}

interface AdminPlan { code: string, name: string, description: string, priceClp: number, bullets: string[], features: string[], limits: Record<'max_products' | 'ai_credits_month' | 'research_month' | 'max_businesses', number>, highlighted: boolean, active: boolean, subscribers: number }
interface Settings { usd_clp: number, payment_fee_pct: number, ai_cost_alert_pct: number }

const adminApi = {
  metrics: async () => await api<Metrics>('/api/core/admin/metrics'),
  users: async (q: string) => (await api<{ users: Array<{ publicId: string, email: string, name: string, role: string, emailVerified: boolean, createdAt: string, lastLoginAt: string | null, business: string | null, plan: string, subscriptionStatus: string | null, credits30: number, products: number }> }>(`/api/core/admin/users?q=${encodeURIComponent(q)}`)).users,
  businesses: async () => (await api<{ businesses: Array<{ publicId: string, name: string, stage: string, category: string | null, owner: string, products: number, createdAt: string }> }>('/api/core/admin/businesses')).businesses,
  plans: async () => (await api<{ plans: AdminPlan[] }>('/api/core/admin/plans')).plans,
  updatePlan: async (code: string, body: Omit<AdminPlan, 'code' | 'subscribers'>) => (await api<{ plans: AdminPlan[] }>(`/api/core/admin/plans/${code}`, { method: 'PUT', body })).plans,
  payments: async () => (await api<{ payments: Array<{ publicId: string, email: string, plan: string, kind: string, amountClp: number, status: string, provider: string, paidAt: string | null, createdAt: string }> }>('/api/core/admin/payments')).payments,
  outbox: async () => (await api<{ emails: Array<{ id: number, to: string, subject: string, template: string, body: string, createdAt: string }> }>('/api/core/admin/outbox')).emails,
  settings: async () => (await api<{ settings: Settings }>('/api/core/admin/settings')).settings,
  updateSettings: async (body: Partial<Settings>) => (await api<{ settings: Settings }>('/api/core/admin/settings', { method: 'PUT', body })).settings,
  runRenewals: async () => await api<{ renewed: number, canceled: number, trialsEnded: number, unpaid: number, failed: number }>('/api/billing/admin/renewals/run', { method: 'POST', body: {} })
}

const TABS = [['metricas', 'Métricas'], ['usuarios', 'Usuarios'], ['emprendimientos', 'Emprendimientos'], ['planes', 'Planes'], ['pagos', 'Pagos'], ['correos', 'Correos'], ['configuracion', 'Configuración']] as const
type Tab = typeof TABS[number][0]
const date = (iso: string | null) => (iso === null ? '—' : new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: '2-digit' }))

export function AdminPage () {
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find(([id]) => id === params.get('tab'))?.[0] ?? 'metricas') as Tab
  return (
    <div className='grid gap-6'>
      <div>
        <h1 className='text-3xl font-semibold tracking-tight'>Administración</h1>
        <p className='text-muted-foreground mt-1'>Salud del negocio: usuarios, ingresos, consumo de IA y configuración.</p>
      </div>
      <nav className='-mx-4 overflow-x-auto px-4'>
        <div className='flex w-max gap-1 border-b'>
          {TABS.map(([id, label]) => (
            <button key={id} onClick={() => setParams(id === 'metricas' ? {} : { tab: id }, { replace: true })} className={cn('relative px-3 py-2.5 text-sm', tab === id ? 'font-medium' : 'text-muted-foreground hover:text-foreground')}>
              {label}{tab === id && <motion.span layoutId='admin-tab' className='bg-primary absolute inset-x-2 -bottom-px h-0.5 rounded-full' />}
            </button>
          ))}
        </div>
      </nav>
      {tab === 'metricas' && <MetricsTab />}
      {tab === 'usuarios' && <UsersTab />}
      {tab === 'emprendimientos' && <BusinessesTab />}
      {tab === 'planes' && <PlansTab />}
      {tab === 'pagos' && <PaymentsTab />}
      {tab === 'correos' && <OutboxTab />}
      {tab === 'configuracion' && <SettingsTab />}
    </div>
  )
}

function Kpi ({ label, value, hint, tone }: { label: string, value: ReactNode, hint?: string, tone?: 'warn' | 'bad' }) {
  return (
    <div className={cn('bg-card rounded-2xl border p-4', tone === 'warn' && 'border-amber-300', tone === 'bad' && 'border-destructive/40')}>
      <p className='text-muted-foreground text-xs'>{label}</p>
      <p className='mt-1 text-2xl font-semibold tracking-tight'>{value}</p>
      {hint !== undefined && <p className='text-muted-foreground mt-1 text-xs'>{hint}</p>}
    </div>
  )
}

function Table ({ head, children }: { head: string[], children: ReactNode }) {
  return (
    <div className='bg-card overflow-x-auto rounded-2xl border'>
      <table className='w-full text-sm'>
        <thead className='text-muted-foreground border-b text-left text-xs'><tr>{head.map(h => <th key={h} className='px-4 py-2.5 font-medium whitespace-nowrap'>{h}</th>)}</tr></thead>
        <tbody className='divide-y'>{children}</tbody>
      </table>
    </div>
  )
}
const Td = ({ children, className }: { children: ReactNode, className?: string }) => <td className={cn('px-4 py-2.5 whitespace-nowrap', className)}>{children}</td>

function MetricsTab () {
  const { data: m, isPending, refetch, isFetching } = useQuery({ queryKey: ['admin', 'metrics'], queryFn: adminApi.metrics })
  if (isPending || m === undefined) return <Skeleton className='h-96 rounded-2xl' />
  const aiAlert = m.margin.aiShareOfRevenuePct !== null && m.margin.aiShareOfRevenuePct > m.margin.alertPct
  return (
    <div className='grid gap-6'>
      <div className='flex flex-wrap items-center gap-2'>
        {m.ai.simulated && <p className='flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-900'><FlaskConical className='size-3.5' /> El costo de IA es simulado (modo mock): estimado como si se usara el modelo real.</p>}
        <Button variant='ghost' size='sm' className='ml-auto' onClick={() => { void refetch() }} disabled={isFetching}><RefreshCw className={cn(isFetching && 'animate-spin')} /> Actualizar</Button>
      </div>
      <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'>
        <Kpi label='MRR (con IVA)' value={formatCLP(m.revenue.mrrGross)} hint={`Neto ${formatCLP(m.revenue.mrrNet)}`} />
        <Kpi label='Suscripciones pagadas' value={m.subscriptions.paying} hint={`${m.subscriptions.trials} en prueba · ${m.subscriptions.unpaid} impagas`} />
        <Kpi label='Conversión a pago' value={`${m.conversionPct}%`} hint={`${m.users.total} usuarios en total`} />
        <Kpi label='Cancelaciones (30 días)' value={m.subscriptions.canceled30} hint={`Churn ${m.churnPct}%`} tone={m.churnPct > 10 ? 'warn' : undefined} />
        <Kpi label='Usuarios activos (30 días)' value={m.users.active30} hint={`${m.users.new30} nuevos`} />
        <Kpi label='Cobrado (30 días)' value={formatCLP(m.revenue.collected30)} hint={`${m.revenue.payments30} pagos aprobados`} />
        <Kpi label='Costo IA (30 días)' value={formatCLP(m.ai.costClp30)} hint={`US$ ${m.ai.costUsd30} · ${formatCLP(m.ai.avgCostClpPerActiveUser)} por usuario activo`} tone={aiAlert ? 'bad' : undefined} />
        <Kpi label='Margen estimado (mes)' value={formatCLP(m.margin.estimated)} hint={m.margin.pct === null ? 'Sin ingresos aún' : `${m.margin.pct}% del ingreso neto`} tone={m.margin.estimated < 0 ? 'bad' : undefined} />
      </div>
      {aiAlert && <p className='border-destructive/30 bg-destructive/5 text-destructive flex gap-2 rounded-xl border p-3 text-sm'><AlertTriangle className='size-4 shrink-0' /> El costo de IA es {m.margin.aiShareOfRevenuePct}% del ingreso neto, sobre la alerta de {m.margin.alertPct}%. Revisa límites de créditos o el enrutamiento de modelos.</p>}
      <p className='text-muted-foreground text-xs'>Margen = ingreso neto − comisión de pago ({formatCLP(m.margin.paymentFees)}) − costo de IA ({formatCLP(m.margin.aiCostClp)}). No incluye infraestructura ni boletas.</p>

      <div className='grid gap-6 lg:grid-cols-2'>
        <section>
          <h3 className='mb-2 font-medium'>Suscripciones por plan</h3>
          <Table head={['Plan', 'Estado', 'Usuarios', 'MRR']}>
            {m.subscriptions.byPlan.length === 0 && <tr><Td className='text-muted-foreground'>Sin suscripciones pagadas.</Td></tr>}
            {m.subscriptions.byPlan.map(p => <tr key={p.code + p.status}><Td>{p.name}</Td><Td>{p.status}</Td><Td>{p.count}</Td><Td>{formatCLP(p.count * p.priceClp)}</Td></tr>)}
          </Table>
        </section>
        <section>
          <h3 className='mb-2 font-medium'>Consumo de IA por operación (30 días)</h3>
          <Table head={['Operación', 'Modelo', 'Llamadas', 'Tokens entrada/salida', 'US$']}>
            {m.ai.byOperation.map(o => <tr key={o.operation + o.model}><Td>{o.operation}</Td><Td className='text-muted-foreground'>{o.model}</Td><Td>{o.calls}</Td><Td>{o.inputTokens.toLocaleString('es-CL')} / {o.outputTokens.toLocaleString('es-CL')}</Td><Td>{o.costUsd.toFixed(4)}</Td></tr>)}
          </Table>
        </section>
      </div>
    </div>
  )
}

function UsersTab () {
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  useEffect(() => { const t = setTimeout(() => setSearch(q), 300); return () => clearTimeout(t) }, [q])
  const { data = [], isPending } = useQuery({ queryKey: ['admin', 'users', search], queryFn: () => adminApi.users(search) })
  return (
    <div className='grid gap-3'>
      <div className='relative max-w-sm'><Search className='text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2' /><Input value={q} onChange={e => setQ(e.target.value)} placeholder='Buscar por correo, nombre o emprendimiento' className='pl-9' /></div>
      {isPending ? <Skeleton className='h-64 rounded-2xl' /> : (
        <Table head={['Usuario', 'Emprendimiento', 'Plan', 'Productos', 'Créditos 30d', 'Registro', 'Último ingreso']}>
          {data.map(u => (
            <tr key={u.publicId}>
              <Td><p className='font-medium'>{u.name}{u.role === 'admin' && <span className='bg-accent ml-1 rounded px-1 text-[10px]'>admin</span>}</p><p className='text-muted-foreground text-xs'>{u.email}{!u.emailVerified && ' · sin verificar'}</p></Td>
              <Td>{u.business ?? '—'}</Td>
              <Td>{u.plan}{u.subscriptionStatus !== null && <span className='text-muted-foreground'> · {u.subscriptionStatus}</span>}</Td>
              <Td>{u.products}</Td><Td>{u.credits30}</Td><Td>{date(u.createdAt)}</Td><Td>{date(u.lastLoginAt)}</Td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  )
}

function BusinessesTab () {
  const { data = [], isPending } = useQuery({ queryKey: ['admin', 'businesses'], queryFn: adminApi.businesses })
  if (isPending) return <Skeleton className='h-64 rounded-2xl' />
  return (
    <Table head={['Emprendimiento', 'Etapa', 'Rubro', 'Dueño', 'Productos', 'Creado']}>
      {data.map(b => <tr key={b.publicId}><Td className='font-medium'>{b.name}</Td><Td>{b.stage}</Td><Td>{b.category ?? '—'}</Td><Td>{b.owner}</Td><Td>{b.products}</Td><Td>{date(b.createdAt)}</Td></tr>)}
    </Table>
  )
}

function PlanEditor ({ plan }: { plan: AdminPlan }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(plan)
  const [bullets, setBullets] = useState(plan.bullets.join('\n'))
  const save = useMutation<AdminPlan[], ApiError>({
    mutationFn: () => adminApi.updatePlan(plan.code, { ...form, bullets: bullets.split('\n').map(b => b.trim()).filter(Boolean) }),
    onSuccess: (plans) => { queryClient.setQueryData(['admin', 'plans'], plans); void queryClient.invalidateQueries({ queryKey: ['plans'] }); toast.success(`Plan ${form.name} guardado`) },
    onError: e => toast.error(e.fieldIssues[0]?.mensaje ?? e.message)
  })
  const limit = (key: keyof AdminPlan['limits'], label: string) => (
    <div className='grid gap-1'><Label className='text-xs'>{label}</Label><NumberInput value={form.limits[key]} onChange={v => setForm({ ...form, limits: { ...form.limits, [key]: v ?? 0 } })} /></div>
  )
  return (
    <section className='bg-card grid gap-3 rounded-2xl border p-5'>
      <div className='flex items-center gap-2'>
        <p className='font-semibold'>{plan.code}</p>
        <span className='text-muted-foreground text-xs'>{plan.subscribers} suscriptores</span>
        <label className='ml-auto flex items-center gap-1.5 text-xs'><input type='checkbox' checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} className='accent-primary' /> Activo</label>
        <label className='flex items-center gap-1.5 text-xs'><input type='checkbox' checked={form.highlighted} onChange={e => setForm({ ...form, highlighted: e.target.checked })} className='accent-primary' /> Destacado</label>
      </div>
      <div className='grid grid-cols-2 gap-2'>
        <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} aria-label='Nombre' />
        <NumberInput money value={form.priceClp} onChange={v => setForm({ ...form, priceClp: v ?? 0 })} aria-label='Precio' />
      </div>
      <Input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} aria-label='Descripción' />
      <div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
        {limit('max_products', 'Productos')}{limit('ai_credits_month', 'Créditos IA/mes')}{limit('research_month', 'Búsquedas/mes')}{limit('max_businesses', 'Negocios')}
      </div>
      <div className='grid gap-1'><Label className='text-xs'>Beneficios (uno por línea, se muestran en la web)</Label><Textarea value={bullets} onChange={e => setBullets(e.target.value)} rows={4} /></div>
      <p className='text-muted-foreground text-xs'>Funciones: {form.features.join(', ')}</p>
      <Button className='justify-self-end' size='sm' onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? <Loader2 className='animate-spin' /> : <Save />} Guardar</Button>
    </section>
  )
}

function PlansTab () {
  const { data, isPending } = useQuery({ queryKey: ['admin', 'plans'], queryFn: adminApi.plans })
  if (isPending || data === undefined) return <Skeleton className='h-96 rounded-2xl' />
  return (
    <div className='grid gap-4'>
      <p className='text-muted-foreground text-sm'>Los cambios de precio aplican a nuevas contrataciones y a las próximas renovaciones. Precios con IVA incluido.</p>
      <div className='grid gap-4 lg:grid-cols-2'>{data.map(p => <PlanEditor key={p.code} plan={p} />)}</div>
    </div>
  )
}

function PaymentsTab () {
  const queryClient = useQueryClient()
  const { data = [], isPending } = useQuery({ queryKey: ['admin', 'payments'], queryFn: adminApi.payments })
  const renewals = useMutation<Awaited<ReturnType<typeof adminApi.runRenewals>>, ApiError>({
    mutationFn: adminApi.runRenewals,
    onSuccess: (r) => { toast.success(`Renovadas ${r.renewed} · canceladas ${r.canceled} · pruebas terminadas ${r.trialsEnded} · impagas ${r.unpaid}`); void queryClient.invalidateQueries({ queryKey: ['admin'] }) },
    onError: e => toast.error(e.message)
  })
  return (
    <div className='grid gap-3'>
      <div className='flex flex-wrap items-center gap-3'>
        <p className='text-muted-foreground flex-1 text-sm'>En AWS las renovaciones corren solas todos los días. En local puedes correrlas a mano.</p>
        <Button variant='outline' size='sm' onClick={() => renewals.mutate()} disabled={renewals.isPending}>{renewals.isPending ? <Loader2 className='animate-spin' /> : <RefreshCw />} Correr renovaciones</Button>
      </div>
      {isPending ? <Skeleton className='h-64 rounded-2xl' /> : (
        <Table head={['Fecha', 'Usuario', 'Plan', 'Tipo', 'Monto', 'Estado', 'Proveedor']}>
          {data.map(p => <tr key={p.publicId}><Td>{date(p.paidAt ?? p.createdAt)}</Td><Td>{p.email}</Td><Td>{p.plan}</Td><Td>{p.kind}</Td><Td>{formatCLP(p.amountClp)}</Td>
            <Td><span className={cn('rounded-full px-2 py-0.5 text-xs', p.status === 'aprobado' ? 'bg-emerald-100 text-emerald-800' : p.status === 'rechazado' ? 'bg-destructive/10 text-destructive' : 'bg-muted')}>{p.status}</span></Td><Td>{p.provider}</Td></tr>)}
        </Table>
      )}
    </div>
  )
}

function OutboxTab () {
  const { data = [], isPending } = useQuery({ queryKey: ['admin', 'outbox'], queryFn: adminApi.outbox })
  if (isPending) return <Skeleton className='h-64 rounded-2xl' />
  return (
    <div className='grid gap-3'>
      <p className='text-muted-foreground text-sm'>En local los correos no se envían: quedan aquí (y en la consola de <code>[core]</code>).</p>
      {data.map(m => (
        <details key={m.id} className='bg-card rounded-xl border p-4 text-sm'>
          <summary className='cursor-pointer'><span className='font-medium'>{m.subject}</span> <span className='text-muted-foreground'>· {m.to} · {date(m.createdAt)}</span></summary>
          <pre className='bg-muted/50 mt-3 overflow-x-auto rounded-lg p-3 text-xs whitespace-pre-wrap'>{m.body}</pre>
        </details>
      ))}
    </div>
  )
}

function SettingsTab () {
  const queryClient = useQueryClient()
  const { data } = useQuery({ queryKey: ['admin', 'settings'], queryFn: adminApi.settings })
  const [form, setForm] = useState<Settings | null>(null)
  useEffect(() => { if (data !== undefined) setForm(data) }, [data])
  const save = useMutation<Settings, ApiError>({
    mutationFn: () => adminApi.updateSettings(form!),
    onSuccess: (s) => { queryClient.setQueryData(['admin', 'settings'], s); void queryClient.invalidateQueries({ queryKey: ['admin', 'metrics'] }); toast.success('Configuración guardada') },
    onError: e => toast.error(e.fieldIssues[0]?.mensaje ?? e.message)
  })
  if (form === null) return <Skeleton className='h-48 rounded-2xl' />
  return (
    <section className='bg-card grid max-w-xl gap-4 rounded-2xl border p-5'>
      <div className='grid gap-1.5'><Label>Valor del dólar (CLP)</Label><NumberInput value={form.usd_clp} onChange={v => setForm({ ...form, usd_clp: v ?? 0 })} /><p className='text-muted-foreground text-xs'>Para convertir el costo de IA a pesos. Actualízalo periódicamente.</p></div>
      <div className='grid gap-1.5'><Label>Comisión de la pasarela de pago</Label><NumberInput decimals value={form.payment_fee_pct} onChange={v => setForm({ ...form, payment_fee_pct: v ?? 0 })} suffix='%' /><p className='text-muted-foreground text-xs'>Verifica la comisión vigente del proveedor elegido.</p></div>
      <div className='grid gap-1.5'><Label>Alerta si la IA supera este % del ingreso neto</Label><NumberInput value={form.ai_cost_alert_pct} onChange={v => setForm({ ...form, ai_cost_alert_pct: v ?? 0 })} suffix='%' /></div>
      <Button className='justify-self-end' onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending && <Loader2 className='animate-spin' />} Guardar</Button>
    </section>
  )
}
