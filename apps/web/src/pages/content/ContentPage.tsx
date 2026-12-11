import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { Copy, FileText, Gift, Instagram, Loader2, MessageCircle, MessagesSquare, Receipt, Reply, Sparkles, Trash2, Trophy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { catalogApi, keys } from '@/services/catalog'
import { copilotKeys } from '@/services/copilot'
import { type ContentType, type GeneratedContent, type Tone, growthApi, growthKeys } from '@/services/growth'
import type { ApiError } from '@/services/http'
import { cn } from '@/lib/utils'

const TYPES: Array<{ id: ContentType, label: string, icon: typeof Instagram, hint: string }> = [
  { id: 'instagram', label: 'Instagram', icon: Instagram, hint: 'Post con hashtags' },
  { id: 'facebook', label: 'Facebook', icon: MessagesSquare, hint: 'Publicación para grupos o página' },
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle, hint: 'Mensaje para clientes' },
  { id: 'descripcion', label: 'Descripción', icon: FileText, hint: 'Para catálogo o marketplace' },
  { id: 'promocion', label: 'Promoción', icon: Gift, hint: 'Ofertas y packs' },
  { id: 'cotizacion', label: 'Cotización', icon: Receipt, hint: 'Formato para completar' },
  { id: 'respuesta', label: 'Respuesta', icon: Reply, hint: 'Para contestar consultas' },
  { id: 'argumentos', label: 'Argumentos', icon: Trophy, hint: 'Por qué elegirte' }
]

const TONES: Array<{ id: Tone, label: string }> = [{ id: 'cercano', label: 'Cercano' }, { id: 'formal', label: 'Formal' }, { id: 'entusiasta', label: 'Entusiasta' }]

export function ContentPage () {
  const queryClient = useQueryClient()
  const [params] = useSearchParams()
  const initialType = TYPES.find(t => t.id === params.get('tipo'))?.id ?? 'instagram'
  const [type, setType] = useState<ContentType>(initialType)
  const [tone, setTone] = useState<Tone>('cercano')
  const [productId, setProductId] = useState<string>(params.get('producto') ?? '')
  const [extra, setExtra] = useState('')
  const [result, setResult] = useState<GeneratedContent | null>(null)
  const { data: products = [] } = useQuery({ queryKey: keys.products, queryFn: catalogApi.products })
  const { data: history = [] } = useQuery({ queryKey: growthKeys.contents, queryFn: growthApi.contents })

  const generate = useMutation<GeneratedContent, ApiError>({
    mutationFn: () => growthApi.generate({ type, tone, productId: productId === '' ? null : productId, extra: extra.trim() === '' ? null : extra.trim() }),
    onSuccess: (c) => { setResult(c); void queryClient.invalidateQueries({ queryKey: growthKeys.contents }); void queryClient.invalidateQueries({ queryKey: copilotKeys.usage }) },
    onError: e => toast.error(e.message, e.code === 'sin_creditos' ? { action: { label: 'Ver planes', onClick: () => { window.location.href = '/app/suscripcion' } } } : undefined)
  })
  const remove = useMutation({
    mutationFn: (id: string) => growthApi.deleteContent(id),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: growthKeys.contents }) }
  })
  const copy = (text: string) => { void navigator.clipboard.writeText(text).then(() => toast.success('Copiado')) }

  return (
    <div className='grid gap-6'>
      <div>
        <h1 className='text-3xl font-semibold tracking-tight'>Contenido comercial</h1>
        <p className='text-muted-foreground mt-1'>Publicaciones, mensajes y cotizaciones escritas con los datos de tu negocio. Revísalas y ajústalas a tu estilo.</p>
      </div>

      <div className='grid gap-6 lg:grid-cols-[1.1fr_1fr]'>
        <section className='bg-card grid content-start gap-5 rounded-2xl border p-5'>
          <div className='grid grid-cols-2 gap-2 sm:grid-cols-4'>
            {TYPES.map(t => (
              <motion.button key={t.id} whileTap={{ scale: 0.97 }} onClick={() => setType(t.id)}
                className={cn('flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors', type === t.id ? 'border-primary bg-accent' : 'hover:bg-muted')}>
                <t.icon className={cn('size-4', type === t.id ? 'text-primary' : 'text-muted-foreground')} />
                <span className='text-sm font-medium'>{t.label}</span>
                <span className='text-muted-foreground text-[11px] leading-tight'>{t.hint}</span>
              </motion.button>
            ))}
          </div>
          <div className='grid gap-4 sm:grid-cols-2'>
            <div className='grid gap-2'>
              <Label>Producto</Label>
              <select value={productId} onChange={e => setProductId(e.target.value)} className='border-input bg-card h-10 rounded-md border px-3 text-sm'>
                <option value=''>Mi emprendimiento en general</option>
                {products.map(p => <option key={p.publicId} value={p.publicId}>{p.name}</option>)}
              </select>
            </div>
            <div className='grid gap-2'>
              <Label>Tono</Label>
              <div className='bg-muted grid grid-cols-3 rounded-lg p-1 text-sm'>
                {TONES.map(t => <button key={t.id} onClick={() => setTone(t.id)} className={cn('rounded-md py-1.5', tone === t.id ? 'bg-card shadow-xs' : 'text-muted-foreground')}>{t.label}</button>)}
              </div>
            </div>
          </div>
          {type === 'promocion' && (
            <div className='grid gap-2'>
              <Label>¿Cuál es la promoción? <span className='text-muted-foreground font-normal'>(opcional)</span></Label>
              <Textarea value={extra} onChange={e => setExtra(e.target.value)} rows={2} maxLength={500} placeholder='Ej: lleva 3 y paga 2 hasta el domingo' />
            </div>
          )}
          <Button size='lg' variant='brand' onClick={() => generate.mutate()} disabled={generate.isPending}>
            {generate.isPending ? <Loader2 className='animate-spin' /> : <Sparkles />} Escribir
          </Button>
        </section>

        <section className='bg-muted/40 relative min-h-64 rounded-2xl border p-5'>
          <AnimatePresence mode='wait'>
            {result === null
              ? <motion.p key='empty' initial={{ opacity: 0 }} animate={{ opacity: 1 }} className='text-muted-foreground text-sm'>Elige qué necesitas y presiona <strong>Escribir</strong>. El texto aparecerá aquí.</motion.p>
              : (
                <motion.div key={result.publicId} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <p className='text-muted-foreground text-xs capitalize'>{result.type} · tono {result.tone}{result.product !== null && ` · ${result.product}`}</p>
                  <p className='mt-3 text-sm leading-relaxed whitespace-pre-wrap'>{result.body}</p>
                  <Button className='mt-5' variant='outline' onClick={() => copy(result.body)}><Copy /> Copiar</Button>
                </motion.div>
                )}
          </AnimatePresence>
        </section>
      </div>

      {history.length > 0 && (
        <section>
          <h2 className='font-medium'>Lo que has creado</h2>
          <ul className='mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
            {history.slice(0, 12).map(c => (
              <li key={c.publicId} className='bg-card group flex flex-col rounded-xl border p-4 text-sm'>
                <p className='text-muted-foreground text-xs capitalize'>{c.type}{c.product !== null && ` · ${c.product}`}</p>
                <p className='mt-2 line-clamp-5 flex-1 whitespace-pre-wrap'>{c.body}</p>
                <div className='mt-3 flex gap-1'>
                  <Button size='sm' variant='ghost' onClick={() => copy(c.body)}><Copy /> Copiar</Button>
                  <Button size='icon' variant='ghost' className='ml-auto opacity-0 group-hover:opacity-100' onClick={() => remove.mutate(c.publicId)} aria-label='Eliminar'><Trash2 /></Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
