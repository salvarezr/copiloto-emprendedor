import { api } from './http'

export interface User {
  publicId: string
  email: string
  name: string
  role: 'user' | 'admin'
  emailVerified: boolean
  createdAt: string
}

interface UserResponse { user: User }
interface MessageResponse { ok: boolean, message: string }

export const authApi = {
  me: async () => (await api<UserResponse>('/api/core/me')).user,
  login: async (body: { email: string, password: string }) =>
    (await api<UserResponse>('/api/core/auth/login', { method: 'POST', body })).user,
  register: async (body: { name: string, email: string, password: string }) =>
    (await api<UserResponse>('/api/core/auth/register', { method: 'POST', body })).user,
  logout: async () => await api<{ ok: boolean }>('/api/core/auth/logout', { method: 'POST' }),
  forgot: async (email: string) => await api<MessageResponse>('/api/core/auth/forgot', { method: 'POST', body: { email } }),
  reset: async (token: string, password: string) =>
    await api<MessageResponse>('/api/core/auth/reset', { method: 'POST', body: { token, password } }),
  verifyEmail: async (token: string) => await api<MessageResponse>('/api/core/auth/verify-email', { method: 'POST', body: { token } }),
  resendVerification: async () => await api<MessageResponse>('/api/core/auth/resend-verification', { method: 'POST' })
}
