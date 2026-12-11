import { motion } from 'motion/react'
import { LogoMark } from './Logo'

export function FullScreenLoader () {
  return (
    <div className='flex min-h-svh items-center justify-center' role='status' aria-label='Cargando'>
      <motion.div
        animate={{ scale: [1, 1.08, 1], opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
      >
        <LogoMark className='size-10' />
      </motion.div>
    </div>
  )
}
