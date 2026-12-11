export class AppError extends Error {
  constructor (
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export const badRequest = (message: string, details?: unknown) => new AppError(400, 'solicitud_invalida', message, details)
export const unauthorized = (message = 'Debes iniciar sesión para continuar.') => new AppError(401, 'no_autenticado', message)
export const forbidden = (message = 'No tienes permiso para hacer esto.') => new AppError(403, 'sin_permiso', message)
export const notFound = (message = 'No encontramos lo que buscas.') => new AppError(404, 'no_encontrado', message)
export const conflict = (message: string) => new AppError(409, 'conflicto', message)
export const tooManyRequests = (message: string) => new AppError(429, 'demasiados_intentos', message)
