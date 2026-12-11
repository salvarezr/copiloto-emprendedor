import { motion } from 'motion/react'
import { BadgeCheck, Calculator, MessageSquareText } from 'lucide-react'
import { EASE, SectionHeading } from '../motion'

const principles = [
  {
    icon: Calculator,
    title: 'Cifras calculadas, no inventadas',
    text: 'Los costos y precios los calcula un motor con fórmulas fijas. La inteligencia artificial conversa contigo, pero nunca inventa números.'
  },
  {
    icon: BadgeCheck,
    title: 'Tu información, bajo tu control',
    text: 'Distingue lo que confirmaste de lo que es un supuesto. Puedes revisar y corregir todo lo que el copiloto sabe de tu negocio.'
  },
  {
    icon: MessageSquareText,
    title: 'Sin palabras difíciles',
    text: '"Lo que te cuesta hacerlo" y "lo que ganas", no "COGS" ni "markup". Pensado para quien nunca estudió negocios.'
  }
]

export function Principles () {
  return (
    <section className='py-28 sm:py-36'>
      <div className='mx-auto max-w-6xl px-4'>
        <SectionHeading eyebrow='Por qué confiar' title='Una asesora que no te vende humo' />
        <div className='mt-16 grid gap-5 md:grid-cols-3'>
          {principles.map((principle, index) => (
            <motion.div
              key={principle.title}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.7, ease: EASE, delay: index * 0.12 }}
              className='bg-card rounded-2xl border p-6'
            >
              <motion.span
                initial={{ rotate: -20, scale: 0.6 }}
                whileInView={{ rotate: 0, scale: 1 }}
                viewport={{ once: true }}
                transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.2 + index * 0.12 }}
                className='bg-gradient-brand flex size-10 items-center justify-center rounded-xl text-white'
              >
                <principle.icon className='size-5' />
              </motion.span>
              <h3 className='mt-5 font-semibold'>{principle.title}</h3>
              <p className='text-muted-foreground mt-2 text-sm leading-relaxed'>{principle.text}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
