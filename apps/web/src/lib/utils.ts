import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn (...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

const clp = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 })

/** $6.990 */
export function formatCLP (value: number): string {
  return clp.format(value)
}

export function firstName (name: string): string {
  return name.trim().split(/\s+/)[0] ?? name
}

/** Evita redirecciones abiertas: solo rutas internas. */
export function safeNext (next: string | null, fallback = '/app'): string {
  if (next === null || !next.startsWith('/') || next.startsWith('//')) return fallback
  return next
}

const clpFine = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 2 })

/** Costos unitarios pequeños (ej: $6,5 por gramo) con hasta 2 decimales. */
export function formatUnitCost (value: number): string {
  return value >= 100 ? formatCLP(Math.round(value)) : clpFine.format(value)
}
