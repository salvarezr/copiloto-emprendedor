import { useEffect, useState } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

interface NumberInputProps {
  value: number | null
  onChange: (value: number | null) => void
  /** Pesos chilenos: muestra $ y separador de miles, sin decimales. */
  money?: boolean
  decimals?: boolean
  suffix?: string
  placeholder?: string
  className?: string
  id?: string
  'aria-label'?: string
}

const format = (value: number | null, money: boolean) =>
  value === null ? '' : money ? value.toLocaleString('es-CL') : String(value).replace('.', ',')

/** Input numérico amigable: acepta "1.500" o "0,5" como se escribe en Chile. */
export function NumberInput ({ value, onChange, money = false, decimals = false, suffix, placeholder, className, id, ...rest }: NumberInputProps) {
  const [text, setText] = useState(format(value, money))

  useEffect(() => {
    const parsed = parse(text)
    if (parsed !== value) setText(format(value, money))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  function parse (raw: string): number | null {
    const clean = money || !decimals ? raw.replace(/\D/g, '') : raw.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '')
    if (clean === '') return null
    const n = Number(clean)
    return Number.isFinite(n) ? n : null
  }

  return (
    <div className={cn('relative', className)}>
      {money && <span className='text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm'>$</span>}
      <Input
        id={id}
        inputMode={decimals ? 'decimal' : 'numeric'}
        value={text}
        placeholder={placeholder}
        aria-label={rest['aria-label']}
        onChange={(e) => {
          const raw = e.target.value
          const n = parse(raw)
          setText(money && n !== null ? n.toLocaleString('es-CL') : raw)
          onChange(n)
        }}
        className={cn(money && 'pl-6', suffix !== undefined && 'pr-12')}
      />
      {suffix !== undefined && <span className='text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm'>{suffix}</span>}
    </div>
  )
}
