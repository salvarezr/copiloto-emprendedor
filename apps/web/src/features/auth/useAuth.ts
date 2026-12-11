import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { authApi, type User } from '@/services/auth'
import { ApiError } from '@/services/http'

export const meQueryKey = ['me'] as const

export function useMe () {
  return useQuery<User, ApiError>({
    queryKey: meQueryKey,
    queryFn: authApi.me,
    retry: (count, error) => error.status !== 401 && count < 1,
    staleTime: 60_000
  })
}

/** Usuario ya autenticado (solo dentro de RequireAuth). */
export function useCurrentUser (): User {
  const { data } = useMe()
  if (data === undefined) throw new Error('useCurrentUser fuera de RequireAuth')
  return data
}

export function useLogout () {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: authApi.logout,
    onSettled: () => {
      queryClient.clear()
      navigate('/ingresar', { replace: true })
      toast('Cerraste sesión. ¡Hasta pronto!')
    }
  })
}
