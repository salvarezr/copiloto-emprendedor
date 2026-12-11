import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'motion/react'
import { Loader2, Pencil, Plus, Trash2, TrendingUp } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { NumberInput } from '@/components/form/NumberInput'
import { homeKey } from '@/pages/app/HomeInsights'
import { type Material, type MaterialInput, UNITS, catalogApi, keys } from '@/services/catalog'
import type { ApiError } from '@/services/http'
import { formatCLP, formatUnitCost } from '@/lib/utils'

export function MaterialsTab () {
  const { data: materials, isPending } = useQuery({ queryKey: keys.materials, queryFn: catalogApi.materials })
  const [editing, setEditing] = useState<Material | 'new' | null>(null)

  return (
    <div className='grid gap-4'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <p className='text-muted-foreground text-sm'>Lo que compras para fabricar. Si un precio cambia, actualízalo aquí y tus costos se recalculan solos.</p>
        <Button size='sm' onClick={() => setEditing('new')}><Plus /> Nuevo material</Button>
      </div>

      <AnimatePresence>{editing !== null && <MaterialForm key={editing === 'new' ? 'new' : editing.publicId} material={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}</AnimatePresence>

      {isPending && <Skeleton className='h-40 rounded-2xl' />}
      {!isPending && materials?.length === 0 && editing === null && (
        <p className='text-muted-foreground rounded-2xl border border-dashed p-8 text-center text-sm'>Aún no registras materiales.</p>
      )}

      <ul className='bg-card divide-y rounded-2xl border'>
        {materials?.map(m => {
          const rise = m.previousUnitCost !== null && m.previousUnitCost > 0 ? ((m.unitCost - m.previousUnitCost) / m.previousUnitCost) * 100 : null
          return (
            <li key={m.publicId} className='group flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3'>
              <div className='min-w-0 flex-1'>
                <p className='font-medium'>{m.name}</p>
                <p className='text-muted-foreground text-xs'>
                  Compras {m.purchaseQty.toLocaleString('es-CL')} {m.unit} a {formatCLP(m.purchaseCost)}{m.supplier !== null && ` · ${m.supplier.name}`} · se usa en {m.usedIn} producto(s)
                </p>
              </div>
              <div className='text-right'>
                <p className='font-medium'>{formatUnitCost(m.unitCost)} <span className='text-muted-foreground text-xs font-normal'>/ {m.unit}</span></p>
                {rise !== null && Math.abs(rise) >= 1 && (
                  <p className={`flex items-center justify-end gap-1 text-xs ${rise > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                    <TrendingUp className={`size-3 ${rise < 0 ? 'rotate-180' : ''}`} /> {rise > 0 ? '+' : ''}{Math.round(rise)}% vs. antes
                  </p>
                )}
              </div>
              <Button variant='ghost' size='icon' onClick={() => setEditing(m)} aria-label={`Editar ${m.name}`}><Pencil /></Button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function MaterialForm ({ material, onDone }: { material: Material | null, onDone: () => void }) {
  const queryClient = useQueryClient()
  const { data: suppliers = [] } = useQuery({ queryKey: keys.suppliers, queryFn: catalogApi.suppliers })
  const [form, setForm] = useState<MaterialInput>({
    name: material?.name ?? '', unit: material?.unit ?? 'g', purchaseQty: material?.purchaseQty ?? 0, purchaseCost: material?.purchaseCost ?? 0, supplierId: material?.supplier?.publicId ?? null
  })
  const [newSupplier, setNewSupplier] = useState('')

  const refresh = () => {
    for (const key of [keys.materials, keys.products, homeKey]) void queryClient.invalidateQueries({ queryKey: key })
    void queryClient.invalidateQueries({ queryKey: ['pricing'] })
  }

  const save = useMutation<Material, ApiError>({
    mutationFn: async () => {
      let supplierId = form.supplierId
      if (supplierId === '__new' && newSupplier.trim() !== '') {
        supplierId = (await catalogApi.createSupplier({ name: newSupplier.trim() })).publicId
        void queryClient.invalidateQueries({ queryKey: keys.suppliers })
      }
      const body = { ...form, supplierId: supplierId === '__new' ? null : supplierId }
      return material === null ? await catalogApi.createMaterial(body) : await catalogApi.updateMaterial(material.publicId, body)
    },
    onSuccess: () => { toast.success('Material guardado'); refresh(); onDone() },
    onError: e => toast.error(e.fieldIssues[0]?.mensaje ?? e.message)
  })
  const remove = useMutation<unknown, ApiError>({
    mutationFn: () => catalogApi.deleteMaterial(material!.publicId),
    onSuccess: () => { toast('Material eliminado'); refresh(); onDone() },
    onError: e => toast.error(e.message)
  })

  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className='overflow-hidden'>
      <div className='bg-accent/40 grid gap-3 rounded-2xl border p-4 sm:grid-cols-2'>
        <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder='Nombre del material' maxLength={120} className='sm:col-span-2' />
        <div className='grid grid-cols-[1fr_110px] gap-2'>
          <NumberInput value={form.purchaseQty || null} onChange={v => setForm({ ...form, purchaseQty: v ?? 0 })} decimals placeholder='Cantidad que compras' />
          <select value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })} className='border-input bg-card h-10 rounded-md border px-2 text-sm'>
            {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
        <NumberInput money value={form.purchaseCost || null} onChange={v => setForm({ ...form, purchaseCost: v ?? 0 })} placeholder='Lo que pagas' />
        <select value={form.supplierId ?? ''} onChange={e => setForm({ ...form, supplierId: e.target.value === '' ? null : e.target.value })} className='border-input bg-card h-10 rounded-md border px-2 text-sm'>
          <option value=''>Sin proveedor</option>
          {suppliers.map(s => <option key={s.publicId} value={s.publicId}>{s.name}</option>)}
          <option value='__new'>+ Nuevo proveedor…</option>
        </select>
        {form.supplierId === '__new'
          ? <Input value={newSupplier} onChange={e => setNewSupplier(e.target.value)} placeholder='Nombre del proveedor' maxLength={120} />
          : <p className='text-muted-foreground self-center text-sm'>{form.purchaseQty > 0 ? `= ${formatUnitCost(form.purchaseCost / form.purchaseQty)} por ${form.unit}` : ''}</p>}
        <div className='flex gap-2 sm:col-span-2'>
          {material !== null && <Button variant='ghost' className='text-destructive' onClick={() => remove.mutate()} disabled={remove.isPending}><Trash2 /> Eliminar</Button>}
          <Button variant='ghost' className='ml-auto' onClick={onDone}>Cancelar</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || form.name.trim().length < 2 || form.purchaseQty <= 0}>
            {save.isPending && <Loader2 className='animate-spin' />} Guardar
          </Button>
        </div>
      </div>
    </motion.div>
  )
}
