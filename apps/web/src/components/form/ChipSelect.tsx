import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ChipSelectProps {
  options: string[]
  value: string[]
  onChange: (value: string[]) => void
  /** Permite agregar opciones propias. */
  allowCustom?: boolean
  multiple?: boolean
  customPlaceholder?: string
}

/** Selección con "chips": rápido de tocar en el celular y sin formularios largos. */
export function ChipSelect ({ options, value, onChange, allowCustom = true, multiple = true, customPlaceholder = 'Otra…' }: ChipSelectProps) {
  const [custom, setCustom] = useState('')
  const all = [...options, ...value.filter(v => !options.includes(v))]

  const toggle = (option: string) => {
    if (!multiple) return onChange(value.includes(option) ? [] : [option])
    onChange(value.includes(option) ? value.filter(v => v !== option) : [...value, option])
  }

  const addCustom = () => {
    const text = custom.trim()
    if (text === '') return
    if (!value.includes(text)) onChange(multiple ? [...value, text] : [text])
    setCustom('')
  }

  return (
    <div className='flex flex-wrap gap-2'>
      <AnimatePresence initial={false}>
        {all.map(option => {
          const selected = value.includes(option)
          return (
            <motion.button
              layout
              key={option}
              type='button'
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => toggle(option)}
              aria-pressed={selected}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm transition-colors',
                selected ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-accent'
              )}
            >
              {selected && <Check className='size-3.5' />}
              {option}
            </motion.button>
          )
        })}
      </AnimatePresence>
      {allowCustom && (
        // div (no form): este componente puede ir dentro de otro formulario.
        <div className='bg-card flex items-center rounded-full border pr-1 pl-3.5 focus-within:ring-[3px] focus-within:ring-ring/40'>
          <input
            value={custom}
            onChange={e => setCustom(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); addCustom() } }}
            placeholder={customPlaceholder}
            maxLength={60}
            className='w-32 bg-transparent py-2 text-sm outline-none'
            aria-label='Agregar otra opción'
          />
          <button type='button' onClick={addCustom} className='hover:bg-accent rounded-full p-1.5' aria-label='Agregar'>
            <Plus className='size-4' />
          </button>
        </div>
      )}
    </div>
  )
}
