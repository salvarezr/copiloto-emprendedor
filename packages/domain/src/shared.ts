import { z } from 'zod'

/** Texto opcional: '' y espacios se guardan como null. */
export const optionalText = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres.`)
  .optional().nullable().transform(value => (value === undefined || value === null || value === '' ? null : value))

export const clp = (label: string, max = 100_000_000) => z.coerce.number({ invalid_type_error: `${label}: ingresa un número.` })
  .int(`${label}: usa pesos sin decimales.`).min(0, `${label} no puede ser negativo.`).max(max, `${label} es demasiado alto.`)

export const toNumber = (value: unknown): number => (value === null || value === undefined ? 0 : Number(value))
export const toNullableNumber = (value: unknown): number | null => (value === null || value === undefined ? null : Number(value))
export const iso = (value: Date | string | null): string | null => (value === null ? null : new Date(value).toISOString())
