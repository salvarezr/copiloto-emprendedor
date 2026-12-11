import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { toast } from 'sonner'
import { ApiError } from '@/services/http'

/** Lleva los errores del backend al formulario: por campo si se puede, si no como toast. */
export function applyFieldErrors<T extends FieldValues> (error: unknown, setError: UseFormSetError<T>, fields: Array<Path<T>>): void {
  if (error instanceof ApiError) {
    let placed = false
    for (const issue of error.fieldIssues) {
      const field = issue.campo as Path<T>
      if (fields.includes(field)) {
        setError(field, { message: issue.mensaje })
        placed = true
      }
    }
    if (!placed) toast.error(error.message)
    return
  }
  toast.error('Algo salió mal. Intenta de nuevo.')
}
