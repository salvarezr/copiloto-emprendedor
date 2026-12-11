export interface FieldIssue {
  campo: string
  mensaje: string
}

export class ApiError extends Error {
  constructor (
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message)
    this.name = 'ApiError'
  }

  /** Errores de validación por campo, si el backend los envió. */
  get fieldIssues (): FieldIssue[] {
    return Array.isArray(this.details) ? (this.details as FieldIssue[]) : []
  }
}

// Un solo refresh a la vez aunque fallen varias consultas en paralelo.
let refreshing: Promise<boolean> | null = null

async function refreshSession (): Promise<boolean> {
  refreshing ??= fetch('/api/core/auth/refresh', { method: 'POST', credentials: 'include' })
    .then(res => res.ok)
    .catch(() => false)
    .finally(() => { setTimeout(() => { refreshing = null }, 0) })
  return await refreshing
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** Interno: evita reintentar más de una vez. */
  retried?: boolean
}

export async function api<T> (path: string, options: RequestOptions = {}): Promise<T> {
  const hasBody = options.body !== undefined
  let res: Response
  try {
    res = await fetch(path, {
      method: options.method ?? 'GET',
      credentials: 'include',
      headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
      body: hasBody ? JSON.stringify(options.body) : undefined
    })
  } catch {
    throw new ApiError(0, 'sin_conexion', 'No pudimos conectarnos. Revisa tu conexión e intenta de nuevo.')
  }

  // Access token vencido: refrescar una vez y reintentar (excepto en los endpoints de auth).
  if (res.status === 401 && options.retried !== true && !path.startsWith('/api/core/auth/')) {
    if (await refreshSession()) return await api<T>(path, { ...options, retried: true })
  }

  const data = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) {
    const error = (data as { error?: { code?: string, message?: string, details?: unknown } } | null)?.error
    throw new ApiError(
      res.status,
      error?.code ?? 'error',
      error?.message ?? 'El servicio no está respondiendo. Intenta de nuevo en un momento.',
      error?.details
    )
  }
  return data as T
}
