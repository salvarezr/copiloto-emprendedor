import { httpHandler, requireUser } from '@copiloto/backend-shared'
import { AuthLogic } from '../../businessLogic/AuthLogic'

export const handler = httpHandler(async (req) => {
  const user = await AuthLogic.getMe(requireUser(req).id)
  return { body: { user } }
})
