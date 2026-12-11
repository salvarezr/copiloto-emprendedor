import { httpHandler } from '@copiloto/backend-shared'
import { PlanDL } from '../../dataLayer/PlanDL'

// Público: lo usa la landing y la pantalla de planes.
export const handler = httpHandler(async () => {
  const plans = await PlanDL.listActive()
  return {
    body: {
      plans: plans.map(plan => ({
        code: plan.code,
        name: plan.name,
        description: plan.description,
        priceClp: plan.price_clp,
        interval: plan.billing_interval,
        features: plan.features,
        bullets: plan.bullets,
        limits: plan.limits,
        highlighted: plan.highlighted === 1
      }))
    }
  }
}, { auth: 'public' })
