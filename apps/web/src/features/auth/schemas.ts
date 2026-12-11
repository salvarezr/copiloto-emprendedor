import { z } from 'zod'

// Mismas reglas que el backend (el backend igual valida: esto es solo para responder rápido).
const email = z.string().trim().min(1, 'Ingresa tu correo.').email('Ingresa un correo válido.')
const newPassword = z.string()
  .min(8, 'Debe tener al menos 8 caracteres.')
  .max(128, 'No puede tener más de 128 caracteres.')
  .regex(/[A-Za-zÁÉÍÓÚáéíóúÑñ]/, 'Incluye al menos una letra.')
  .regex(/\d/, 'Incluye al menos un número.')

export const loginSchema = z.object({ email, password: z.string().min(1, 'Ingresa tu contraseña.') })
export const registerSchema = z.object({ name: z.string().trim().min(2, 'Ingresa tu nombre.').max(80, 'Es demasiado largo.'), email, password: newPassword })
export const forgotSchema = z.object({ email })
export const resetSchema = z.object({ password: newPassword, confirm: z.string() })
  .refine(v => v.password === v.confirm, { path: ['confirm'], message: 'Las contraseñas no coinciden.' })

export type LoginValues = z.infer<typeof loginSchema>
export type RegisterValues = z.infer<typeof registerSchema>
export type ForgotValues = z.infer<typeof forgotSchema>
export type ResetValues = z.infer<typeof resetSchema>
