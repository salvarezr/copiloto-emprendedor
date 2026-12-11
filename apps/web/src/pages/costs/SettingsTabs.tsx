import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { Info, Loader2, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { NumberInput } from '@/components/form/NumberInput'
import { homeKey } from '@/pages/app/HomeInsights'
import { type Business, businessApi, businessKey, useBusiness } from '@/services/business'
import { type Channel, type FixedCost, catalogApi, keys } from '@/services/catalog'
import type { ApiError } from '@/services/http'
import { cn, formatCLP } from '@/lib/utils'

function useRefreshPricing () {
  const queryClient = useQueryClient()
  return () => {
    for (const key of [keys.products, homeKey, ['pricing'], ['preview']]) void queryClient.invalidateQueries({ queryKey: key })
  }
}

// ---------- Gastos fijos ----------

export function FixedCostsTab () {
  const queryClient = useQueryClient()
  const refresh = useRefreshPricing()
  const { data, isPending } = useQuery({ queryKey: keys.fixedCosts, queryFn: catalogApi.fixedCosts })
  const [items, setItems] = useState<FixedCost[]>([])
  useEffect(() => { if (data !== undefined) setItems(data.items) }, [data])

  const save = useMutation<{ items: FixedCost[], total: number }, ApiError>({
    mutationFn: () => catalogApi.saveFixedCosts(items.filter(i => i.name.trim() !== '')),
    onSuccess: (res) => { queryClient.setQueryData(keys.fixedCosts, res); refresh(); toast.success('Gastos fijos guardados') },
    onError: e => toast.error(e.fieldIssues[0]?.mensaje ?? e.message)
  })

  if (isPending) return <Skeleton className='h-48 rounded-2xl' />
  const total = items.reduce((sum, i) => sum + (i.monthlyAmount || 0), 0)

  return (
    <div className='bg-card grid gap-4 rounded-2xl border p-5'>
      <p className='text-muted-foreground text-sm'>Lo que pagas todos los meses aunque no vendas: arriendo, luz, internet, transporte, plataformas… Se reparten entre las unidades que vendes al mes.</p>
      <ul className='grid gap-2'>
        <AnimatePresence initial={false}>
          {items.map((item, index) => (
            <motion.li key={index} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }} className='grid grid-cols-[1fr_150px_auto] gap-2'>
              <Input value={item.name} onChange={e => setItems(its => its.map((it, i) => i === index ? { ...it, name: e.target.value } : it))} placeholder='Ej: Arriendo del taller' maxLength={120} />
              <NumberInput money value={item.monthlyAmount || null} onChange={v => setItems(its => its.map((it, i) => i === index ? { ...it, monthlyAmount: v ?? 0 } : it))} placeholder='Al mes' />
              <Button variant='ghost' size='icon' onClick={() => setItems(its => its.filter((_, i) => i !== index))} aria-label='Quitar'><X /></Button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <div className='flex flex-wrap items-center gap-3'>
        <Button variant='outline' size='sm' onClick={() => setItems(its => [...its, { name: '', monthlyAmount: 0 }])}><Plus /> Agregar gasto</Button>
        <p className='ml-auto text-sm'>Total mensual: <span className='font-semibold'>{formatCLP(total)}</span></p>
        <Button onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending && <Loader2 className='animate-spin' />} Guardar</Button>
      </div>
    </div>
  )
}

// ---------- Canales de venta ----------

type ChannelDraft = Omit<Channel, 'publicId'>

export function ChannelsTab () {
  const queryClient = useQueryClient()
  const refresh = useRefreshPricing()
  const { data, isPending } = useQuery({ queryKey: keys.channels, queryFn: catalogApi.channels })
  const [items, setItems] = useState<ChannelDraft[]>([])
  useEffect(() => { if (data !== undefined) setItems(data.map(({ publicId: _, ...rest }) => rest)) }, [data])

  const save = useMutation<Channel[], ApiError>({
    mutationFn: () => catalogApi.saveChannels(items.filter(i => i.name.trim() !== '')),
    onSuccess: (res) => { queryClient.setQueryData(keys.channels, res); refresh(); toast.success('Canales guardados') },
    onError: e => toast.error(e.fieldIssues[0]?.mensaje ?? e.message)
  })

  const add = (name = '') => setItems(its => [...its, { name, commissionPct: 0, fixedFee: 0, isDefault: its.length === 0 }])
  const update = (index: number, patch: Partial<ChannelDraft>) => setItems(its => its.map((it, i) => i === index ? { ...it, ...patch } : it))

  if (isPending) return <Skeleton className='h-48 rounded-2xl' />

  return (
    <div className='bg-card grid gap-4 rounded-2xl border p-5'>
      <p className='text-muted-foreground text-sm'>Dónde vendes y cuánto te cobra cada canal. El canal por defecto se usa en tus cálculos.</p>
      <p className='flex gap-2 rounded-lg bg-sky-50 p-3 text-xs text-sky-900'>
        <Info className='mt-0.5 size-3.5 shrink-0' /> Revisa la comisión vigente de cada plataforma en su sitio: cambian seguido y dependen del tipo de cuenta.
      </p>
      <div className='text-muted-foreground hidden grid-cols-[1fr_110px_130px_90px_auto] gap-2 px-1 text-xs sm:grid'>
        <span>Canal</span><span>Comisión</span><span>Cargo por venta</span><span>Por defecto</span><span />
      </div>
      <ul className='grid gap-2'>
        {items.map((item, index) => (
          <li key={index} className='grid grid-cols-2 gap-2 sm:grid-cols-[1fr_110px_130px_90px_auto]'>
            <Input value={item.name} onChange={e => update(index, { name: e.target.value })} placeholder='Ej: Instagram' maxLength={80} className='col-span-2 sm:col-span-1' />
            <NumberInput value={item.commissionPct} onChange={v => update(index, { commissionPct: v ?? 0 })} decimals suffix='%' aria-label='Comisión' />
            <NumberInput money value={item.fixedFee || null} onChange={v => update(index, { fixedFee: v ?? 0 })} placeholder='0' />
            <label className='flex items-center gap-2 text-sm'>
              <input type='radio' name='default-channel' checked={item.isDefault} onChange={() => setItems(its => its.map((it, i) => ({ ...it, isDefault: i === index })))} className='accent-primary' />
              <span className='sm:sr-only'>Por defecto</span>
            </label>
            <Button variant='ghost' size='icon' onClick={() => setItems(its => its.filter((_, i) => i !== index))} aria-label='Quitar'><X /></Button>
          </li>
        ))}
      </ul>
      <div className='flex flex-wrap gap-2'>
        {['Venta directa', 'Instagram', 'WhatsApp', 'Feria', 'Mercado Libre'].filter(n => !items.some(i => i.name === n)).map(n => (
          <button key={n} onClick={() => add(n)} className='hover:bg-accent rounded-full border px-3 py-1 text-xs'>+ {n}</button>
        ))}
        <Button variant='outline' size='sm' onClick={() => add()}><Plus /> Otro</Button>
        <Button className='ml-auto' onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending && <Loader2 className='animate-spin' />} Guardar</Button>
      </div>
    </div>
  )
}

// ---------- Configuración de precios ----------

export function PricingSettingsTab () {
  const queryClient = useQueryClient()
  const refresh = useRefreshPricing()
  const { data: business, isPending } = useBusiness()
  const [form, setForm] = useState<Partial<Business>>({})
  const [desiredIncome, setDesiredIncome] = useState<number | null>(null)
  const [monthHours, setMonthHours] = useState<number | null>(80)

  useEffect(() => {
    if (business !== null && business !== undefined) {
      setForm({
        hourlyRateClp: business.hourlyRateClp, targetMarginPct: business.targetMarginPct, premiumMarginPct: business.premiumMarginPct,
        monthlyUnitsEstimate: business.monthlyUnitsEstimate, vatMode: business.vatMode, roundPrices: business.roundPrices
      })
    }
  }, [business])

  const save = useMutation<Business, ApiError>({
    mutationFn: () => businessApi.update(form),
    onSuccess: (b) => { queryClient.setQueryData(businessKey, b); refresh(); toast.success('Configuración guardada') },
    onError: e => toast.error(e.fieldIssues[0]?.mensaje ?? e.message)
  })

  if (isPending || business === null || business === undefined) return <Skeleton className='h-72 rounded-2xl' />
  const suggestedRate = desiredIncome !== null && monthHours !== null && monthHours > 0 ? Math.round(desiredIncome / monthHours / 10) * 10 : null

  return (
    <div className='grid gap-6 lg:grid-cols-2'>
      <section className='bg-card grid content-start gap-4 rounded-2xl border p-5'>
        <div>
          <h3 className='font-medium'>¿Cuánto vale tu hora?</h3>
          <p className='text-muted-foreground text-sm'>Tu trabajo también es un costo. Si no lo cuentas, estás regalando tu tiempo.</p>
        </div>
        <NumberInput money value={form.hourlyRateClp ?? null} onChange={v => setForm({ ...form, hourlyRateClp: v })} placeholder='Ej: 5.000' className='max-w-xs' />
        <div className='bg-muted/50 grid gap-3 rounded-xl p-4'>
          <p className='text-sm font-medium'>¿No sabes cuánto poner? Calculémoslo</p>
          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='grid gap-1.5'><Label className='text-xs'>¿Cuánto te gustaría ganar al mes?</Label><NumberInput money value={desiredIncome} onChange={setDesiredIncome} placeholder='Ej: 500.000' /></div>
            <div className='grid gap-1.5'><Label className='text-xs'>¿Cuántas horas trabajarías al mes?</Label><NumberInput value={monthHours} onChange={setMonthHours} suffix='h' /></div>
          </div>
          {suggestedRate !== null && (
            <div className='flex flex-wrap items-center gap-3 text-sm'>
              <span>Tu hora vale <strong>{formatCLP(suggestedRate)}</strong></span>
              <Button size='sm' variant='outline' onClick={() => setForm({ ...form, hourlyRateClp: suggestedRate })}>Usar este valor</Button>
            </div>
          )}
        </div>
      </section>

      <section className='bg-card grid content-start gap-5 rounded-2xl border p-5'>
        <h3 className='font-medium'>Cómo calculamos tus precios</h3>
        {(['targetMarginPct', 'premiumMarginPct'] as const).map(field => (
          <div key={field} className='grid gap-2'>
            <div className='flex justify-between'>
              <Label>{field === 'targetMarginPct' ? 'Margen objetivo' : 'Margen premium'}</Label>
              <span className='text-sm font-medium'>{form[field] ?? 0}%</span>
            </div>
            <input type='range' min={0} max={80} value={form[field] ?? 0} onChange={e => setForm({ ...form, [field]: Number(e.target.value) })} className='accent-primary' />
          </div>
        ))}
        <p className='text-muted-foreground -mt-2 text-xs'>El margen es lo que te queda de cada venta como % del precio. Un margen de 40% en un producto de $10.000 son $4.000 de ganancia.</p>

        <div className='grid gap-2'>
          <Label>¿Cuántas unidades vendes al mes, más o menos?</Label>
          <NumberInput value={form.monthlyUnitsEstimate ?? null} onChange={v => setForm({ ...form, monthlyUnitsEstimate: v })} placeholder='Ej: 60' className='max-w-xs' />
          <p className='text-muted-foreground text-xs'>Sirve para repartir los gastos fijos entre tus productos.</p>
        </div>

        <div className='grid gap-2'>
          <Label>IVA</Label>
          <div className='bg-muted grid grid-cols-2 rounded-lg p-1 text-sm'>
            {([['sin_iva', 'No emito con IVA'], ['con_iva', 'Mis precios incluyen IVA']] as const).map(([value, label]) => (
              <button key={value} onClick={() => setForm({ ...form, vatMode: value })} className={cn('rounded-md px-2 py-1.5', form.vatMode === value ? 'bg-card shadow-xs' : 'text-muted-foreground')}>{label}</button>
            ))}
          </div>
        </div>

        <label className='flex items-center gap-3 text-sm'>
          <input type='checkbox' checked={form.roundPrices ?? true} onChange={e => setForm({ ...form, roundPrices: e.target.checked })} className='accent-primary size-4' />
          Redondear precios sugeridos a $X.990
        </label>

        <Button className='justify-self-end' onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending && <Loader2 className='animate-spin' />} Guardar configuración</Button>
      </section>
    </div>
  )
}
