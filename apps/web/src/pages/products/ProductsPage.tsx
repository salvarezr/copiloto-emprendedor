import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { Package, Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useBusiness } from '@/services/business'
import { type Product, catalogApi, keys } from '@/services/catalog'
import type { ApiError } from '@/services/http'
import { cn, formatCLP } from '@/lib/utils'
import { ProductEditor } from './ProductEditor'

export function MarginBadge ({ product, target }: { product: Product, target: number }) {
  const current = product.analysis?.current ?? null
  if (current === null) return <span className='bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs'>Sin precio</span>
  const tone = current.profit < 0 ? 'bg-destructive/10 text-destructive' : current.marginPct < target ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
  return <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', tone)}>{current.profit < 0 ? 'Con pérdida' : `Margen ${Math.round(current.marginPct)}%`}</span>
}

export function ProductThumb ({ product, className }: { product: Pick<Product, 'name' | 'imageUrl'>, className?: string }) {
  return product.imageUrl !== null
    ? <img src={product.imageUrl} alt='' className={cn('bg-muted object-cover', className)} loading='lazy' />
    : (
      <div className={cn('bg-gradient-brand flex items-center justify-center text-2xl font-semibold text-white/90', className)}>
        {product.name.slice(0, 1).toUpperCase()}
      </div>
      )
}

export function ProductsPage () {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const { data: business } = useBusiness()
  const { data: products, isPending, error } = useQuery<Product[], ApiError>({ queryKey: keys.products, queryFn: catalogApi.products })
  const editing = params.get('editar')
  const creating = params.get('nuevo') === '1'
  const target = business?.targetMarginPct ?? 40

  const close = () => { params.delete('editar'); params.delete('nuevo'); setParams(params, { replace: true }) }
  const visible = (products ?? []).filter(p => p.name.toLowerCase().includes(search.toLowerCase()) || (p.category ?? '').toLowerCase().includes(search.toLowerCase()))

  if (error?.code === 'sin_emprendimiento') {
    return (
      <div className='rounded-2xl border border-dashed p-10 text-center'>
        <p className='font-medium'>Primero cuéntanos de tu emprendimiento</p>
        <Button asChild className='mt-4'><Link to='/bienvenida'>Comenzar</Link></Button>
      </div>
    )
  }

  return (
    <div className='grid gap-6'>
      <div className='flex flex-wrap items-end gap-4'>
        <div className='flex-1'>
          <h1 className='text-3xl font-semibold tracking-tight'>Productos</h1>
          <p className='text-muted-foreground mt-1'>Tu catálogo con lo que te cuesta hacer cada producto y cuánto ganas.</p>
        </div>
        <Button onClick={() => setParams({ nuevo: '1' })}><Plus /> Nuevo producto</Button>
      </div>

      {(products?.length ?? 0) > 4 && (
        <div className='relative max-w-sm'>
          <Search className='text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2' />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder='Buscar producto…' className='pl-9' />
        </div>
      )}

      {isPending && <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className='h-64 rounded-2xl' />)}</div>}

      {!isPending && products?.length === 0 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className='flex flex-col items-center rounded-2xl border border-dashed px-6 py-16 text-center'>
          <span className='bg-accent text-accent-foreground flex size-12 items-center justify-center rounded-xl'><Package className='size-5' /></span>
          <p className='mt-4 font-medium'>Aún no tienes productos</p>
          <p className='text-muted-foreground mt-1 max-w-sm text-sm'>Agrega el que más vendes (o el que quieres vender). Con sus materiales y tu tiempo calculamos su costo real.</p>
          <Button className='mt-6' onClick={() => setParams({ nuevo: '1' })}><Plus /> Agregar mi primer producto</Button>
        </motion.div>
      )}

      <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
        <AnimatePresence>
          {visible.map((product, index) => (
            <motion.button
              layout
              key={product.publicId}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ delay: index * 0.03 }}
              whileHover={{ y: -4 }}
              onClick={() => setParams({ editar: product.publicId })}
              className='bg-card group overflow-hidden rounded-2xl border text-left shadow-xs transition-shadow hover:shadow-lg'
            >
              <ProductThumb product={product} className='aspect-[4/3] w-full' />
              <div className='p-4'>
                <div className='flex items-start justify-between gap-2'>
                  <div className='min-w-0'>
                    <p className='truncate font-medium'>{product.name}</p>
                    <p className='text-muted-foreground truncate text-xs'>{product.category ?? (product.type === 'servicio' ? 'Servicio' : 'Sin categoría')}</p>
                  </div>
                  <MarginBadge product={product} target={target} />
                </div>
                <div className='mt-4 grid grid-cols-2 gap-2 text-sm'>
                  <div><p className='text-muted-foreground text-xs'>Te cuesta</p><p className='font-medium'>{formatCLP(product.analysis?.unitCost ?? 0)}</p></div>
                  <div><p className='text-muted-foreground text-xs'>Lo vendes a</p><p className='font-medium'>{product.currentPrice === null ? '—' : formatCLP(product.currentPrice)}</p></div>
                </div>
              </div>
            </motion.button>
          ))}
        </AnimatePresence>
      </div>

      <ProductEditor open={creating || editing !== null} productId={editing} onClose={close} />
    </div>
  )
}
