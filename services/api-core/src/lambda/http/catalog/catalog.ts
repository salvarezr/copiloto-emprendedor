import { httpHandler, parseInput, requireUser, type HttpRequest } from '@copiloto/backend-shared'
import { BusinessLogic, CatalogLogic, channelsSchema, fixedCostsSchema, materialSchema, supplierSchema } from '@copiloto/domain'

const businessOf = async (req: HttpRequest) => await BusinessLogic.requireCurrent(requireUser(req).id)
const id = (req: HttpRequest) => req.params.id ?? ''

// Materiales
export const listMaterials = httpHandler(async (req) => ({ body: { materials: await CatalogLogic.listMaterials((await businessOf(req)).id) } }))
export const createMaterial = httpHandler(async (req) => {
  const material = await CatalogLogic.createMaterial((await businessOf(req)).id, parseInput(materialSchema, req.body))
  return { status: 201, body: { material } }
})
export const updateMaterial = httpHandler(async (req) => ({
  body: { material: await CatalogLogic.updateMaterial((await businessOf(req)).id, id(req), parseInput(materialSchema, req.body)) }
}))
export const removeMaterial = httpHandler(async (req) => {
  await CatalogLogic.removeMaterial((await businessOf(req)).id, id(req))
  return { body: { ok: true } }
})

// Proveedores
export const listSuppliers = httpHandler(async (req) => ({ body: { suppliers: await CatalogLogic.listSuppliers((await businessOf(req)).id) } }))
export const createSupplier = httpHandler(async (req) => {
  const supplier = await CatalogLogic.createSupplier((await businessOf(req)).id, parseInput(supplierSchema, req.body))
  return { status: 201, body: { supplier } }
})
export const updateSupplier = httpHandler(async (req) => {
  await CatalogLogic.updateSupplier((await businessOf(req)).id, id(req), parseInput(supplierSchema, req.body))
  return { body: { ok: true } }
})
export const removeSupplier = httpHandler(async (req) => {
  await CatalogLogic.removeSupplier((await businessOf(req)).id, id(req))
  return { body: { ok: true } }
})

// Categorías
export const listCategories = httpHandler(async (req) => ({ body: { categories: await CatalogLogic.listCategories((await businessOf(req)).id) } }))

// Gastos fijos (PUT reemplaza la lista completa)
export const listFixedCosts = httpHandler(async (req) => ({ body: await CatalogLogic.listFixedCosts((await businessOf(req)).id) }))
export const replaceFixedCosts = httpHandler(async (req) => ({
  body: await CatalogLogic.replaceFixedCosts((await businessOf(req)).id, parseInput(fixedCostsSchema, req.body))
}))

// Canales de venta (PUT reemplaza la lista completa)
export const listChannels = httpHandler(async (req) => ({ body: { channels: await CatalogLogic.listChannels((await businessOf(req)).id) } }))
export const replaceChannels = httpHandler(async (req) => ({
  body: { channels: await CatalogLogic.replaceChannels((await businessOf(req)).id, parseInput(channelsSchema, req.body)) }
}))
