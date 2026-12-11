import { z } from 'zod'
import { type HttpRequest, httpHandler, parseInput, requireUser } from '@copiloto/backend-shared'
import { BusinessLogic, PricingLogic, ProductLogic, productMaterialsSchema, productSchema } from '@copiloto/domain'

const businessOf = async (req: HttpRequest) => await BusinessLogic.requireCurrent(requireUser(req).id)

// GET /products → productos con su análisis de costo (canal por defecto)
export const list = httpHandler(async (req) => {
  const business = await businessOf(req)
  const portfolio = await PricingLogic.portfolio(business.id)
  return {
    body: {
      products: portfolio.items.map(item => ({
        ...item.product,
        analysis: { unitCost: item.unitCost, minimumPrice: item.minimumPrice, suggestedPrice: item.suggestedPrice, current: item.current, hasCalculation: item.hasCalculation }
      }))
    }
  }
})

export const get = httpHandler(async (req) => {
  const business = await businessOf(req)
  return { body: { product: await ProductLogic.get(business.id, req.params.id ?? '') } }
})

export const create = httpHandler(async (req) => {
  const user = requireUser(req)
  const business = await BusinessLogic.requireCurrent(user.id)
  const product = await ProductLogic.create(user.id, business.id, parseInput(productSchema, req.body))
  return { status: 201, body: { product } }
})

export const update = httpHandler(async (req) => {
  const business = await businessOf(req)
  return { body: { product: await ProductLogic.update(business.id, req.params.id ?? '', parseInput(productSchema, req.body)) } }
})

export const remove = httpHandler(async (req) => {
  const business = await businessOf(req)
  await ProductLogic.remove(business.id, req.params.id ?? '')
  return { body: { ok: true } }
})

// PUT /products/{id}/materials
export const setMaterials = httpHandler(async (req) => {
  const business = await businessOf(req)
  const { items } = parseInput(productMaterialsSchema, req.body)
  return { body: { product: await ProductLogic.setMaterials(business.id, req.params.id ?? '', items) } }
})

// POST /products/{id}/image  { dataUrl }
export const uploadImage = httpHandler(async (req) => {
  const business = await businessOf(req)
  const { dataUrl } = parseInput(z.object({ dataUrl: z.string().max(3_000_000, 'La foto es muy pesada (máximo 2 MB).') }), req.body)
  return { body: { product: await ProductLogic.setImage(business.id, req.params.id ?? '', dataUrl) } }
})

// GET /products/{id}/image → binario (requiere sesión: la foto es privada)
export const getImage = httpHandler(async (req) => {
  const business = await businessOf(req)
  const image = await ProductLogic.getImage(business.id, req.params.id ?? '')
  return { binary: { data: image.data, contentType: image.mime, maxAgeSeconds: 86400 } }
})

export const removeImage = httpHandler(async (req) => {
  const business = await businessOf(req)
  await ProductLogic.removeImage(business.id, req.params.id ?? '')
  return { body: { ok: true } }
})
