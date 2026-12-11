import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Calculator, ImagePlus, Loader2, Plus, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Sheet } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { NumberInput } from '@/components/form/NumberInput'
import { homeKey } from '@/pages/app/HomeInsights'
import { type Material, type PricingResult, type Product, type ProductInput, UNITS, catalogApi, keys, resizeImage } from '@/services/catalog'
import { ApiError } from '@/services/http'
import { formatCLP, formatUnitCost } from '@/lib/utils'
import { CostBar } from '@/pages/costs/CostBar'

interface Row { key: string, materialId: string, quantity: number | null }

const emptyInput: ProductInput = {
  name: '', type: 'producto', description: null, category: null, unitsPerBatch: 1, laborMinutesPerBatch: 0, wastePct: 0, packagingCost: 0, otherCosts: 0, currentPrice: null
}

let rowSeq = 0
const newRow = (materialId = '', quantity: number | null = null): Row => ({ key: `r${++rowSeq}`, materialId, quantity })

function useDebounced<T> (value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => { const t = setTimeout(() => setDebounced(value), ms); return () => clearTimeout(t) }, [value, ms])
  return debounced
}

export function ProductEditor ({ open, productId, onClose }: { open: boolean, productId: string | null, onClose: () => void }) {
  const queryClient = useQueryClient()
  const { data: product } = useQuery({ queryKey: ['product', productId], queryFn: () => catalogApi.product(productId!), enabled: open && productId !== null })
  const { data: materials = [] } = useQuery({ queryKey: keys.materials, queryFn: catalogApi.materials, enabled: open })
  const { data: categories = [] } = useQuery({ queryKey: keys.categories, queryFn: catalogApi.categories, enabled: open })

  const [form, setForm] = useState<ProductInput>(emptyInput)
  const [rows, setRows] = useState<Row[]>([])
  const [image, setImage] = useState<{ dataUrl: string } | 'remove' | null>(null)
  const [newMaterialOpen, setNewMaterialOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setImage(null)
    setNewMaterialOpen(false)
    if (productId === null) { setForm(emptyInput); setRows([newRow()]); return }
    if (product !== undefined) {
      setForm({
        name: product.name, type: product.type, description: product.description, category: product.category, unitsPerBatch: product.unitsPerBatch,
        laborMinutesPerBatch: product.laborMinutesPerBatch, wastePct: product.wastePct, packagingCost: product.packagingCost,
        otherCosts: product.otherCosts, currentPrice: product.currentPrice
      })
      setRows(product.materials.length > 0 ? product.materials.map(m => newRow(m.materialId, m.quantity)) : [newRow()])
    }
  }, [open, productId, product])

  const set = (patch: Partial<ProductInput>) => setForm(prev => ({ ...prev, ...patch }))
  const validRows = rows.filter(r => r.materialId !== '' && r.quantity !== null && r.quantity > 0)
  const previewBody = useDebounced({
    unitsPerBatch: form.unitsPerBatch > 0 ? form.unitsPerBatch : 1, laborMinutesPerBatch: form.laborMinutesPerBatch, wastePct: form.wastePct,
    packagingCost: form.packagingCost, otherCosts: form.otherCosts,
    materials: validRows.map(r => ({ materialId: r.materialId, quantity: r.quantity! }))
  }, 350)
  const preview = useQuery<PricingResult, ApiError>({ queryKey: ['preview', previewBody], queryFn: () => catalogApi.preview(previewBody), enabled: open, placeholderData: prev => prev })

  const save = useMutation<Product, ApiError>({
    mutationFn: async () => {
      const saved = productId === null ? await catalogApi.createProduct(form) : await catalogApi.updateProduct(productId, form)
      let result = await catalogApi.setMaterials(saved.publicId, validRows.map(r => ({ materialId: r.materialId, quantity: r.quantity! })))
      if (image === 'remove') await catalogApi.deleteImage(saved.publicId)
      else if (image !== null) result = await catalogApi.uploadImage(saved.publicId, image.dataUrl)
      return result
    },
    onSuccess: () => {
      toast.success(productId === null ? 'Producto creado' : 'Cambios guardados')
      void queryClient.invalidateQueries({ queryKey: keys.products })
      void queryClient.invalidateQueries({ queryKey: keys.materials })
      void queryClient.invalidateQueries({ queryKey: homeKey })
      void queryClient.invalidateQueries({ queryKey: ['product', productId] })
      onClose()
    },
    onError: (e) => {
      if (e.code === 'limite_plan') toast.error(e.message, { action: { label: 'Ver planes', onClick: () => { window.location.href = '/app/suscripcion' } } })
      else toast.error(e.fieldIssues[0]?.mensaje ?? e.message)
    }
  })

  const remove = useMutation<unknown, ApiError>({
    mutationFn: () => catalogApi.deleteProduct(productId!),
    onSuccess: () => { toast('Producto eliminado'); void queryClient.invalidateQueries({ queryKey: keys.products }); void queryClient.invalidateQueries({ queryKey: homeKey }); onClose() },
    onError: e => toast.error(e.message)
  })

  async function onFile (file: File | undefined) {
    if (file === undefined) return
    try {
      setImage({ dataUrl: await resizeImage(file) })
    } catch {
      toast.error('No pudimos leer esa imagen.')
    }
  }

  const imageSrc = image === 'remove' ? null : image !== null ? image.dataUrl : product?.imageUrl ?? null
  const result = preview.data
  const materialById = new Map(materials.map(m => [m.publicId, m]))
  const hours = Math.floor(form.laborMinutesPerBatch / 60)
  const minutes = form.laborMinutesPerBatch % 60

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={productId === null ? 'Nuevo producto' : 'Editar producto'}
      description='Todo se calcula por tanda: lo que usas y el tiempo que te toma hacer una tanda completa.'
      width='sm:max-w-3xl'
      footer={
        <div className='flex items-center gap-2'>
          {productId !== null && (
            <Button variant='ghost' className='text-destructive' onClick={() => { if (confirm('¿Eliminar este producto?')) remove.mutate() }} disabled={remove.isPending}>
              <Trash2 /> Eliminar
            </Button>
          )}
          {productId !== null && <Button asChild variant='outline' className='ml-auto'><Link to={`/app/costos?producto=${productId}`}><Calculator /> Calcular precio</Link></Button>}
          <Button className={productId === null ? 'ml-auto' : ''} onClick={() => save.mutate()} disabled={save.isPending || form.name.trim().length < 2}>
            {save.isPending && <Loader2 className='animate-spin' />} Guardar
          </Button>
        </div>
      }
    >
      <div className='grid gap-8 lg:grid-cols-[1fr_260px]'>
        <div className='grid gap-8'>
          {/* Datos */}
          <section className='grid gap-4'>
            <div className='flex gap-4'>
              <button type='button' onClick={() => fileRef.current?.click()} className='bg-muted hover:bg-muted/70 relative flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed'>
                {imageSrc !== null ? <img src={imageSrc} alt='' className='size-full object-cover' /> : <ImagePlus className='text-muted-foreground size-6' />}
              </button>
              <input ref={fileRef} type='file' accept='image/jpeg,image/png,image/webp' className='hidden' onChange={e => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
              <div className='grid flex-1 gap-2'>
                <Label htmlFor='p-name'>Nombre</Label>
                <Input id='p-name' value={form.name} onChange={e => set({ name: e.target.value })} maxLength={120} placeholder='Ej: Vela de soya 180 g' autoFocus={productId === null} />
                {imageSrc !== null && <button type='button' className='text-muted-foreground justify-self-start text-xs hover:underline' onClick={() => setImage('remove')}>Quitar foto</button>}
              </div>
            </div>
            <div className='grid gap-4 sm:grid-cols-2'>
              <div className='grid gap-2'>
                <Label>Tipo</Label>
                <div className='bg-muted grid grid-cols-2 rounded-lg p-1 text-sm'>
                  {(['producto', 'servicio'] as const).map(t => (
                    <button key={t} type='button' onClick={() => set({ type: t })} className={`rounded-md py-1.5 capitalize ${form.type === t ? 'bg-card shadow-xs' : 'text-muted-foreground'}`}>{t}</button>
                  ))}
                </div>
              </div>
              <div className='grid gap-2'>
                <Label htmlFor='p-cat'>Categoría</Label>
                <Input id='p-cat' list='p-categories' value={form.category ?? ''} onChange={e => set({ category: e.target.value || null })} maxLength={80} placeholder='Ej: Velas' />
                <datalist id='p-categories'>{categories.map(c => <option key={c.publicId} value={c.name} />)}</datalist>
              </div>
            </div>
            <div className='grid gap-2'>
              <Label htmlFor='p-desc'>Descripción <span className='text-muted-foreground font-normal'>(opcional)</span></Label>
              <Textarea id='p-desc' value={form.description ?? ''} onChange={e => set({ description: e.target.value || null })} rows={2} maxLength={1000} placeholder='Lo usa el asistente comercial para escribir tus publicaciones.' />
            </div>
          </section>

          {/* Materiales */}
          <section className='grid gap-3'>
            <div>
              <h3 className='font-medium'>Materiales por tanda</h3>
              <p className='text-muted-foreground text-sm'>¿Qué usas para hacer una tanda y cuánto?</p>
            </div>
            <div className='grid max-w-xs gap-2'>
              <Label>¿Cuántas unidades salen por tanda?</Label>
              <NumberInput value={form.unitsPerBatch} onChange={v => set({ unitsPerBatch: v ?? 0 })} decimals suffix='un.' />
            </div>
            <ul className='grid gap-2'>
              <AnimatePresence initial={false}>
                {rows.map(row => {
                  const material = materialById.get(row.materialId)
                  return (
                    <motion.li key={row.key} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className='grid grid-cols-[1fr_110px_auto] items-center gap-2'>
                      <select value={row.materialId} onChange={e => setRows(rs => rs.map(r => r.key === row.key ? { ...r, materialId: e.target.value } : r))} className='border-input bg-card h-10 min-w-0 rounded-md border px-2 text-sm'>
                        <option value=''>Elige un material…</option>
                        {materials.map(m => <option key={m.publicId} value={m.publicId}>{m.name} ({formatUnitCost(m.unitCost)}/{m.unit})</option>)}
                      </select>
                      <NumberInput value={row.quantity} onChange={v => setRows(rs => rs.map(r => r.key === row.key ? { ...r, quantity: v } : r))} decimals suffix={material?.unit} aria-label='Cantidad' />
                      <Button variant='ghost' size='icon' onClick={() => setRows(rs => rs.filter(r => r.key !== row.key))} aria-label='Quitar material'><X /></Button>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
            <div className='flex flex-wrap gap-2'>
              <Button variant='outline' size='sm' onClick={() => setRows(rs => [...rs, newRow()])}><Plus /> Otro material</Button>
              <Button variant='ghost' size='sm' onClick={() => setNewMaterialOpen(v => !v)}><Plus /> Crear material nuevo</Button>
            </div>
            <AnimatePresence>
              {newMaterialOpen && <QuickMaterialForm onCreated={(m) => { setNewMaterialOpen(false); setRows(rs => [...rs.filter(r => r.materialId !== ''), newRow(m.publicId)]) }} />}
            </AnimatePresence>
          </section>

          {/* Tiempo y extras */}
          <section className='grid gap-4 sm:grid-cols-2'>
            <div className='grid gap-2'>
              <Label>Tiempo para hacer una tanda</Label>
              <div className='grid grid-cols-2 gap-2'>
                <NumberInput value={hours} onChange={v => set({ laborMinutesPerBatch: (v ?? 0) * 60 + minutes })} suffix='h' aria-label='Horas' />
                <NumberInput value={minutes} onChange={v => set({ laborMinutesPerBatch: hours * 60 + Math.min(59, v ?? 0) })} suffix='min' aria-label='Minutos' />
              </div>
            </div>
            <div className='grid gap-2'>
              <Label>Merma o pérdida de material</Label>
              <NumberInput value={form.wastePct} onChange={v => set({ wastePct: v ?? 0 })} decimals suffix='%' />
            </div>
            <div className='grid gap-2'>
              <Label>Embalaje por unidad</Label>
              <NumberInput money value={form.packagingCost} onChange={v => set({ packagingCost: v ?? 0 })} />
            </div>
            <div className='grid gap-2'>
              <Label>Otros costos por unidad</Label>
              <NumberInput money value={form.otherCosts} onChange={v => set({ otherCosts: v ?? 0 })} />
            </div>
            <div className='grid gap-2 sm:col-span-2'>
              <Label>¿A cuánto lo vendes hoy? <span className='text-muted-foreground font-normal'>(si ya lo vendes)</span></Label>
              <NumberInput money value={form.currentPrice} onChange={v => set({ currentPrice: v })} placeholder='Déjalo en blanco si aún no lo vendes' className='max-w-xs' />
            </div>
          </section>
        </div>

        {/* Vista previa (calculada en el backend) */}
        <aside className='lg:sticky lg:top-0 lg:self-start'>
          <div className='bg-muted/40 rounded-2xl border p-4'>
            <p className='text-muted-foreground text-xs'>Te cuesta hacer cada unidad</p>
            <p className='mt-1 text-3xl font-semibold tracking-tight'>{result === undefined ? '—' : formatCLP(result.unitCost)}</p>
            {result !== undefined && (
              <>
                <CostBar breakdown={result.breakdown} className='mt-4' />
                <div className='mt-4 grid gap-1 text-sm'>
                  <div className='flex justify-between'><span className='text-muted-foreground'>Precio sugerido</span><span className='font-medium'>{result.prices.objetivo.feasible ? formatCLP(result.prices.objetivo.price) : '—'}</span></div>
                  <div className='flex justify-between'><span className='text-muted-foreground'>Para no perder</span><span>{formatCLP(result.prices.minimo.price)}</span></div>
                </div>
                {result.warnings.length > 0 && (
                  <ul className='mt-4 grid gap-2'>
                    {result.warnings.map(w => (
                      <li key={w.code} className='flex gap-2 text-xs text-amber-800'><AlertTriangle className='mt-0.5 size-3.5 shrink-0' />{w.message}</li>
                    ))}
                  </ul>
                )}
              </>
            )}
            {preview.isFetching && <Loader2 className='text-muted-foreground mt-3 size-4 animate-spin' />}
          </div>
        </aside>
      </div>
    </Sheet>
  )
}

function QuickMaterialForm ({ onCreated }: { onCreated: (m: Material) => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('g')
  const [qty, setQty] = useState<number | null>(null)
  const [cost, setCost] = useState<number | null>(null)
  const create = useMutation<Material, ApiError>({
    mutationFn: () => catalogApi.createMaterial({ name, unit, purchaseQty: qty ?? 0, purchaseCost: cost ?? 0 }),
    onSuccess: (m) => { void queryClient.invalidateQueries({ queryKey: keys.materials }); toast.success(`${m.name} agregado`); onCreated(m) },
    onError: e => toast.error(e.fieldIssues[0]?.mensaje ?? e.message)
  })

  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className='overflow-hidden'>
      <div className='bg-accent/40 grid gap-3 rounded-xl border p-4'>
        <p className='text-sm font-medium'>Nuevo material: ¿cómo lo compras?</p>
        <Input value={name} onChange={e => setName(e.target.value)} placeholder='Nombre (ej: Cera de soya)' maxLength={120} />
        <div className='grid grid-cols-[1fr_110px] gap-2'>
          <NumberInput value={qty} onChange={setQty} decimals placeholder='Cantidad que compras' />
          <select value={unit} onChange={e => setUnit(e.target.value)} className='border-input bg-card h-10 rounded-md border px-2 text-sm'>
            {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>
        <NumberInput money value={cost} onChange={setCost} placeholder='Lo que pagas por esa cantidad' />
        {qty !== null && qty > 0 && cost !== null && (
          <p className='text-muted-foreground text-xs'>= {formatUnitCost(cost / qty)} por {unit}</p>
        )}
        <Button size='sm' onClick={() => create.mutate()} disabled={create.isPending || name.trim().length < 2 || qty === null || qty <= 0 || cost === null}>
          {create.isPending && <Loader2 className='animate-spin' />} Agregar material
        </Button>
      </div>
    </motion.div>
  )
}
