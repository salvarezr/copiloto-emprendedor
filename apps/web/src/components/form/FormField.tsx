import { useId, useState } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { AnimatePresence, motion } from 'motion/react'
import { Eye, EyeOff } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface FormFieldProps {
  label: string
  registration: UseFormRegisterReturn
  error?: string
  type?: 'text' | 'email' | 'password'
  autoComplete?: string
  placeholder?: string
  hint?: string
  autoFocus?: boolean
}

/** Label + input + error animado. Para contraseñas agrega botón de mostrar/ocultar. */
export function FormField ({ label, registration, error, type = 'text', autoComplete, placeholder, hint, autoFocus }: FormFieldProps) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const isPassword = type === 'password'
  const describedBy = error !== undefined ? `${id}-error` : hint !== undefined ? `${id}-hint` : undefined

  return (
    <div className='grid gap-2'>
      <Label htmlFor={id}>{label}</Label>
      <div className='relative'>
        <Input
          id={id}
          type={isPassword && visible ? 'text' : type}
          autoComplete={autoComplete}
          placeholder={placeholder}
          autoFocus={autoFocus}
          aria-invalid={error !== undefined}
          aria-describedby={describedBy}
          className={isPassword ? 'pr-10' : undefined}
          {...registration}
        />
        {isPassword && (
          <button
            type='button'
            onClick={() => setVisible(v => !v)}
            className='text-muted-foreground hover:text-foreground absolute inset-y-0 right-0 flex w-10 items-center justify-center'
            aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          >
            {visible ? <EyeOff className='size-4' /> : <Eye className='size-4' />}
          </button>
        )}
      </div>
      <AnimatePresence initial={false} mode='wait'>
        {error !== undefined
          ? (
            <motion.p
              key='error'
              id={`${id}-error`}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className='text-destructive text-sm'
            >
              {error}
            </motion.p>
            )
          : hint !== undefined
            ? <p key='hint' id={`${id}-hint`} className='text-muted-foreground text-xs'>{hint}</p>
            : null}
      </AnimatePresence>
    </div>
  )
}
