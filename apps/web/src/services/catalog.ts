import { api } from './http'

export type PriceKey = 'minimo' | 'objetivo' | 'premium'

export interface PriceEvaluation {
  price: number
  netRevenue: number
  vat: number
  channelFee: number
  profit: number
  marginPct: number
  markupPct: number | null
}

export interface PriceLevel extends PriceEvaluation {
  key: PriceKey
  requestedMarginPct: number
  feasible: boolean
}

export interface PricingResult {
  engineVersion: string
  materialsDetail: Array<{ name: string, unit?: string, quantity: number, unitCost: number, total: number }>
  breakdown: { materials: number, labor: number, packaging: number, other: number, fixed: number }
  unitCost: number
  batchCost: number
  prices: Record<PriceKey, PriceLevel>
  warnings: Array<{ code: string, message: string }>
}

export interface ProductMaterial { materialId: string, name: string, unit: string, quantity: number, unitCost: number }

export interface Product {
  publicId: string
  type: 'producto' | 'servicio'
  name: string
  description: string | null
  category: string | null
  unitsPerBatch: number
  laborMinutesPerBatch: number
  wastePct: number
  packagingCost: number
  otherCosts: number
  currentPrice: number | null
  status: 'activo' | 'borrador'
  imageUrl: string | null
  materials: ProductMaterial[]
  analysis?: { unitCost: number, minimumPrice: number, suggestedPrice: number | null, current: PriceEvaluation | null, hasCalculation: boolean }
}

export interface ProductInput {
  name: string
  type: 'producto' | 'servicio'
  description: string | null
  category: string | null
  unitsPerBatch: number
  laborMinutesPerBatch: number
  wastePct: number
  packagingCost: number
  otherCosts: number
  currentPrice: number | null
}

export interface Material {
  publicId: string
  name: string
  unit: string
  purchaseQty: number
  purchaseCost: number
  unitCost: number
  previousUnitCost: number | null
  supplier: { publicId: string, name: string } | null
  usedIn: number
}

export interface MaterialInput { name: string, unit: string, purchaseQty: number, purchaseCost: number, supplierId?: string | null }
export interface Supplier { publicId: string, name: string, contact: string | null, notes: string | null }
export interface Channel { publicId: string, name: string, commissionPct: number, fixedFee: number, isDefault: boolean }
export interface FixedCost { publicId?: string, name: string, monthlyAmount: number }

export interface ProductPricing {
  product: { publicId: string, name: string, currentPrice: number | null }
  channel: Channel | null
  result: PricingResult
  current: PriceEvaluation | null
}

export interface DiscountSimulation {
  original: PriceEvaluation
  discounted: PriceEvaluation
  discountPct: number
  extraSalesNeededPct: number | null
}

export const UNITS = ['unidad', 'g', 'kg', 'ml', 'l', 'cm', 'm', 'hoja', 'paquete']

export const catalogApi = {
  products: async () => (await api<{ products: Product[] }>('/api/core/products')).products,
  product: async (id: string) => (await api<{ product: Product }>(`/api/core/products/${id}`)).product,
  createProduct: async (body: ProductInput) => (await api<{ product: Product }>('/api/core/products', { method: 'POST', body })).product,
  updateProduct: async (id: string, body: ProductInput) => (await api<{ product: Product }>(`/api/core/products/${id}`, { method: 'PUT', body })).product,
  deleteProduct: async (id: string) => await api(`/api/core/products/${id}`, { method: 'DELETE' }),
  setMaterials: async (id: string, items: Array<{ materialId: string, quantity: number }>) =>
    (await api<{ product: Product }>(`/api/core/products/${id}/materials`, { method: 'PUT', body: { items } })).product,
  uploadImage: async (id: string, dataUrl: string) => (await api<{ product: Product }>(`/api/core/products/${id}/image`, { method: 'POST', body: { dataUrl } })).product,
  deleteImage: async (id: string) => await api(`/api/core/products/${id}/image`, { method: 'DELETE' }),

  materials: async () => (await api<{ materials: Material[] }>('/api/core/materials')).materials,
  createMaterial: async (body: MaterialInput) => (await api<{ material: Material }>('/api/core/materials', { method: 'POST', body })).material,
  updateMaterial: async (id: string, body: MaterialInput) => (await api<{ material: Material }>(`/api/core/materials/${id}`, { method: 'PUT', body })).material,
  deleteMaterial: async (id: string) => await api(`/api/core/materials/${id}`, { method: 'DELETE' }),

  suppliers: async () => (await api<{ suppliers: Supplier[] }>('/api/core/suppliers')).suppliers,
  createSupplier: async (body: { name: string, contact?: string | null }) => (await api<{ supplier: Supplier }>('/api/core/suppliers', { method: 'POST', body })).supplier,
  categories: async () => (await api<{ categories: Array<{ publicId: string, name: string }> }>('/api/core/categories')).categories,

  fixedCosts: async () => await api<{ items: FixedCost[], total: number }>('/api/core/fixed-costs'),
  saveFixedCosts: async (items: FixedCost[]) => await api<{ items: FixedCost[], total: number }>('/api/core/fixed-costs', { method: 'PUT', body: { items } }),
  channels: async () => (await api<{ channels: Channel[] }>('/api/core/sales-channels')).channels,
  saveChannels: async (items: Array<Omit<Channel, 'publicId'>>) => (await api<{ channels: Channel[] }>('/api/core/sales-channels', { method: 'PUT', body: { items } })).channels,

  calculate: async (body: { productId: string, channelId?: string, targetMarginPct?: number, premiumMarginPct?: number }) =>
    await api<ProductPricing>('/api/core/pricing/calculate', { method: 'POST', body }),
  preview: async (body: Omit<ProductInput, 'name' | 'type' | 'description' | 'category' | 'currentPrice'> & { materials: Array<{ materialId: string, quantity: number }> }) =>
    (await api<{ result: PricingResult }>('/api/core/pricing/preview', { method: 'POST', body })).result,
  simulate: async (body: { productId: string, channelId?: string, price: number, discountPct: number }) =>
    await api<DiscountSimulation>('/api/core/pricing/simulate', { method: 'POST', body }),
  save: async (body: { productId: string, channelId?: string, targetMarginPct?: number, premiumMarginPct?: number, apply?: PriceKey | number }) =>
    await api<ProductPricing & { chosenPrice: number | null }>('/api/core/pricing/save', { method: 'POST', body }),
  history: async (id: string) => (await api<{ history: Array<{ publicId: string, channel: string | null, unitCost: number, chosenPrice: number | null, targetPrice: number, createdBy: string, createdAt: string }> }>(`/api/core/products/${id}/pricing/history`)).history
}

export const keys = {
  products: ['products'] as const,
  materials: ['materials'] as const,
  suppliers: ['suppliers'] as const,
  categories: ['categories'] as const,
  fixedCosts: ['fixed-costs'] as const,
  channels: ['channels'] as const
}

/** Achica la foto en el navegador antes de subirla (máx. 1200 px, JPEG). */
export async function resizeImage (file: File, max = 1200): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.85)
}
