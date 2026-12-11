import { z } from 'zod'

const email = z.string({ required_error: 'Ingresa tu correo.' })
  .trim().toLowerCase()
  .min(1, 'Ingresa tu correo.')
  .max(254, 'El correo es demasiado largo.')
  .email('Ingresa un correo válido.')

const newPassword = z.string({ required_error: 'Ingresa una contraseña.' })
  .min(8, 'La contraseña debe tener al menos 8 caracteres.')
  .max(128, 'La contraseña no puede tener más de 128 caracteres.')
  .regex(/[A-Za-zÁÉÍÓÚáéíóúÑñ]/, 'La contraseña debe incluir al menos una letra.')
  .regex(/\d/, 'La contraseña debe incluir al menos un número.')

const token = z.string({ required_error: 'Falta el código del enlace.' }).min(20, 'El enlace no es válido.').max(200, 'El enlace no es válido.')

export const registerSchema = z.object({
  name: z.string({ required_error: 'Ingresa tu nombre.' }).trim().min(2, 'Ingresa tu nombre.').max(80, 'El nombre es demasiado largo.'),
  email,
  password: newPassword
})

export const loginSchema = z.object({
  email,
  password: z.string({ required_error: 'Ingresa tu contraseña.' }).min(1, 'Ingresa tu contraseña.').max(128, 'Contraseña inválida.')
})

export const forgotPasswordSchema = z.object({ email })
export const resetPasswordSchema = z.object({ token, password: newPassword })
export const verifyEmailSchema = z.object({ token })

export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>

export interface RequestContext {
  ip: string
  userAgent: string
}

/** Lo único que se expone del usuario hacia el front. */
export interface PublicUser {
  publicId: string
  email: string
  name: string
  role: 'user' | 'admin'
  emailVerified: boolean
  createdAt: string
}
