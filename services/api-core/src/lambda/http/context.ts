import type { HttpRequest } from '@copiloto/backend-shared'
import type { RequestContext } from '../../interfaces/auth'

export const contextFrom = (req: HttpRequest): RequestContext => ({ ip: req.ip, userAgent: req.userAgent })
