import { httpHandler, parseInput, requireUser } from '@copiloto/backend-shared'
import { BusinessLogic, MemoryLogic, factCreateSchema, factUpdateSchema } from '@copiloto/domain'

// GET /business/memory
export const list = httpHandler(async (req) => {
  const business = await BusinessLogic.requireCurrent(requireUser(req).id)
  return { body: { facts: await MemoryLogic.list(business.id) } }
})

// POST /business/memory
export const create = httpHandler(async (req) => {
  const business = await BusinessLogic.requireCurrent(requireUser(req).id)
  const fact = await MemoryLogic.create(business.id, parseInput(factCreateSchema, req.body))
  return { status: 201, body: { fact } }
})

// PATCH /business/memory/{id}
export const update = httpHandler(async (req) => {
  const business = await BusinessLogic.requireCurrent(requireUser(req).id)
  const fact = await MemoryLogic.update(business.id, req.params.id ?? '', parseInput(factUpdateSchema, req.body))
  return { body: { fact } }
})

// DELETE /business/memory/{id}
export const remove = httpHandler(async (req) => {
  const business = await BusinessLogic.requireCurrent(requireUser(req).id)
  await MemoryLogic.remove(business.id, req.params.id ?? '')
  return { body: { ok: true } }
})
