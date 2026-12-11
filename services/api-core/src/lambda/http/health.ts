import { env, httpHandler, query } from '@copiloto/backend-shared'

export const handler = httpHandler(async () => {
  let database = 'ok'
  try {
    await query('SELECT 1')
  } catch {
    database = 'sin conexión'
  }
  return { body: { ok: database === 'ok', service: 'api-core', stage: env.stage, database } }
}, { auth: 'public' })
