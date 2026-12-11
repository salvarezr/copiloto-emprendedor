import { buildSessionCookies, httpHandler, parseInput } from '@copiloto/backend-shared'
import { AuthLogic } from '../../../businessLogic/AuthLogic'
import { loginSchema } from '../../../interfaces/auth'
import { contextFrom } from '../context'

export const handler = httpHandler(async (req) => {
  const input = parseInput(loginSchema, req.body)
  const { user, session } = await AuthLogic.login(input, contextFrom(req))
  return { body: { user }, cookies: buildSessionCookies(session) }
}, { auth: 'public' })
