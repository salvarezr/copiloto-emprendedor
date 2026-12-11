import { useLayoutEffect, useRef, useState } from 'react'
import { motion, useMotionValue, useScroll, useTransform } from 'motion/react'
import { FileText, Gift, Instagram, MessageCircle, Receipt, Reply } from 'lucide-react'
import { ExampleTag } from '../motion'

const cards = [
  { icon: Instagram, title: 'Publicación de Instagram', text: 'Hecha a mano con cera de soya 🌿 Aromas que duran hasta 40 horas. Pide la tuya por DM ✨ #velasdesoya #regaloshechosamano' },
  { icon: MessageCircle, title: 'Mensaje de WhatsApp', text: '¡Hola! Te cuento que esta semana tenemos el pack de 3 velas en $10.990. ¿Te reservo uno?' },
  { icon: FileText, title: 'Descripción de producto', text: 'Vela de soya de 180 g en frasco de vidrio reutilizable. Mecha de algodón, sin parafina. Ideal para regalo.' },
  { icon: Receipt, title: 'Cotización', text: '20 velas personalizadas para matrimonio · $3.590 c/u · Total $71.800 · Entrega en 10 días hábiles.' },
  { icon: Gift, title: 'Promoción', text: 'Día de la Madre: lleva 2 velas y la tarjeta personalizada va de regalo. Solo hasta el domingo.' },
  { icon: Reply, title: 'Respuesta a un cliente', text: '¡Gracias por tu mensaje! Sí hacemos envíos a regiones por Starken. El costo depende de la ciudad, ¿a dónde lo enviamos?' }
]

/**
 * Carrusel horizontal manejado por el scroll vertical: la sección se fija
 * y las tarjetas avanzan hacia la izquierda mientras bajas.
 */
export function ContentRail () {
  const sectionRef = useRef<HTMLElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const [distance, setDistance] = useState(0)
  const distanceMv = useMotionValue(0)

  useLayoutEffect(() => {
    const measure = () => {
      const track = trackRef.current
      if (track === null) return
      const value = Math.max(0, track.scrollWidth - window.innerWidth)
      setDistance(value)
      distanceMv.set(value)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [distanceMv])

  const { scrollYProgress } = useScroll({ target: sectionRef, offset: ['start start', 'end end'] })
  const x = useTransform(() => -scrollYProgress.get() * distanceMv.get())

  return (
    <section ref={sectionRef} className='bg-foreground text-background relative' style={{ height: `calc(100svh + ${distance}px)` }}>
      <div className='sticky top-0 flex h-svh flex-col justify-center overflow-hidden'>
        <div className='mx-auto w-full max-w-6xl px-4'>
          <p className='text-sm font-medium text-[color:var(--brand-2)]'>Asistente comercial</p>
          <h2 className='mt-3 max-w-2xl text-3xl font-semibold tracking-tight sm:text-5xl'>
            Escribe por ti, <span className='font-display font-normal italic'>con tu estilo.</span>
          </h2>
        </div>
        <motion.div ref={trackRef} style={{ x }} className='mt-12 flex w-max gap-5 px-4 xl:px-[calc((100vw-72rem)/2+1rem)]'>
          {cards.map((card, index) => (
            <motion.article
              key={card.title}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.05, duration: 0.6 }}
              className='flex w-[78vw] max-w-[340px] shrink-0 flex-col rounded-2xl border border-white/10 bg-white/[0.06] p-6 backdrop-blur'
            >
              <div className='flex items-center gap-3'>
                <span className='bg-gradient-brand flex size-9 items-center justify-center rounded-lg text-white'><card.icon className='size-4' /></span>
                <p className='font-medium'>{card.title}</p>
              </div>
              <p className='mt-5 flex-1 text-sm leading-relaxed text-white/75'>{card.text}</p>
              <ExampleTag className='mt-5 self-start bg-white/10 text-white/60' />
            </motion.article>
          ))}
        </motion.div>
      </div>
    </section>
  )
}
