import { buildSessionCookies, httpHandler, parseInput } from '@copiloto/backend-shared'
import { AuthLogic } from '../../../businessLogic/AuthLogic'
import { registerSchema } from '../../../interfaces/auth'
import { contextFrom } from '../context'

export const handler = httpHandler(async (req) => {
  const input = parseInput(registerSchema, req.body)
  const { user, session } = await AuthLogic.register(input, contextFrom(req))
  return { status: 201, body: { user }, cookies: buildSessionCookies(session) }
}, { auth: 'public' })
