import { httpHandler, parseInput, requireUser, type HttpRequest } from '@copiloto/backend-shared'
import { BusinessLogic, InsightsLogic, PricingLogic, calculateSchema, previewSchema, saveSchema, simulateSchema } from '@copiloto/domain'

const businessOf = async (req: HttpRequest) => await BusinessLogic.requireCurrent(requireUser(req).id)

// POST /pricing/calculate  (no guarda)
export const calculate = httpHandler(async (req) => ({
  body: await PricingLogic.calculate((await businessOf(req)).id, parseInput(calculateSchema, req.body))
}))

// POST /pricing/preview  (borrador mientras se edita un producto)
export const preview = httpHandler(async (req) => ({
  body: { result: await PricingLogic.preview((await businessOf(req)).id, parseInput(previewSchema, req.body)) }
}))

// POST /pricing/simulate  (descuentos)
export const simulate = httpHandler(async (req) => ({
  body: await PricingLogic.simulate((await businessOf(req)).id, parseInput(simulateSchema, req.body))
}))

// POST /pricing/save  (guarda el cálculo y opcionalmente adopta un precio)
export const save = httpHandler(async (req) => ({
  body: await PricingLogic.save((await businessOf(req)).id, parseInput(saveSchema, req.body), 'usuario')
}))

// GET /products/{id}/pricing/history
export const history = httpHandler(async (req) => ({
  body: { history: await PricingLogic.history((await businessOf(req)).id, req.params.id ?? '') }
}))

// GET /home → resumen para Inicio + recomendaciones del mentor
export const home = httpHandler(async (req) => ({ body: await InsightsLogic.forBusiness((await businessOf(req)).id) }))
