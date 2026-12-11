import { httpHandler, parseInput, requireUser } from '@copiloto/backend-shared'
import { BusinessLogic, businessUpdateSchema, onboardingSchema, toPublicBusiness } from '@copiloto/domain'

// GET /business → { business | null }
export const get = httpHandler(async (req) => {
  const business = await BusinessLogic.getCurrent(requireUser(req).id)
  return { body: { business: business === null ? null : toPublicBusiness(business) } }
})

// POST /onboarding
export const onboarding = httpHandler(async (req) => {
  const input = parseInput(onboardingSchema, req.body)
  const business = await BusinessLogic.completeOnboarding(requireUser(req).id, input, req.ip)
  return { status: 201, body: { business: toPublicBusiness(business) } }
})

// PATCH /business
export const update = httpHandler(async (req) => {
  const changes = parseInput(businessUpdateSchema, req.body)
  const business = await BusinessLogic.update(requireUser(req).id, changes)
  return { body: { business: toPublicBusiness(business) } }
})
