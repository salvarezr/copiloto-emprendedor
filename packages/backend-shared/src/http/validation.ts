import type { ZodType, ZodTypeDef } from 'zod'
import { AppError } from './errors'

export interface FieldIssue {
  campo: string
  mensaje: string
}

/** Valida y tipa la entrada. Errores en español y por campo, listos para mostrar en el formulario. */
export function parseInput<T> (schema: ZodType<T, ZodTypeDef, unknown>, data: unknown): T {
  const result = schema.safeParse(data)
  if (result.success) return result.data
  const issues: FieldIssue[] = result.error.issues.map(issue => ({
    campo: issue.path.join('.') || '_',
    mensaje: issue.message
  }))
  throw new AppError(400, 'validacion', 'Revisa los datos ingresados.', issues)
}
