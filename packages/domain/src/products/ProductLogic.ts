import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { badRequest, detectImageMime, execute, getStorage, notFound, query, queryOne, withTransaction } from '@copiloto/backend-shared'
import { CatalogLogic } from '../catalog/CatalogLogic'
import { PlanLogic } from '../plans/PlanLogic'
import { clp, iso, optionalText, toNumber } from '../shared'

export const productSchema = z.object({
  name: z.string().trim().min(2, 'Ingresa el nombre del producto.').max(120),
  type: z.enum(['producto', 'servicio']).default('producto'),
  description: optionalText(1000),
  category: optionalText(80),
  unitsPerBatch: z.coerce.number().positive('Las unidades por tanda deben ser mayores a 0.').max(100_000).default(1),
  laborMinutesPerBatch: z.coerce.number().int().min(0).max(100_000).default(0),
  wastePct: z.coerce.number().min(0).max(90, 'La merma no puede superar 90%.').default(0),
  packagingCost: clp('Embalaje', 10_000_000).default(0),
  otherCosts: clp('Otros costos', 10_000_000).default(0),
  currentPrice: clp('Precio actual', 100_000_000).nullable().optional(),
  status: z.enum(['activo', 'borrador']).default('activo')
})

export type ProductInput = z.infer<typeof productSchema>

export const productMaterialsSchema = z.object({
  items: z.array(z.object({
    materialId: z.string().uuid('Material inválido.'),
    quantity: z.coerce.number().positive('La cantidad debe ser mayor a 0.').max(1_000_000)
  })).max(40, 'Máximo 40 materiales por producto.')
})

export interface ProductRow {
  id: number
  public_id: string
  business_id: number
  type: 'producto' | 'servicio'
  name: string
  description: string | null
  category_name: string | null
  units_per_batch: number
  labor_minutes_per_batch: number
  waste_pct: number
  packaging_cost: number
  other_costs: number
  current_price: number | null
  status: 'activo' | 'borrador'
  image_public_id: string | null
  created_at: Date
  updated_at: Date
}

export interface ProductMaterialRow {
  product_id: number
  material_public_id: string
  name: string
  unit: string
  quantity: number
  unit_cost: number
}

const PRODUCT_SELECT = `
  SELECT p.*, c.name AS category_name,
         (SELECT i.public_id FROM product_images i WHERE i.product_id = p.id ORDER BY i.id DESC LIMIT 1) AS image_public_id
    FROM products p LEFT JOIN product_categories c ON c.id = p.category_id`

export const toProduct = (row: ProductRow, materials: ProductMaterialRow[] = []) => ({
  publicId: row.public_id,
  type: row.type,
  name: row.name,
  description: row.description,
  category: row.category_name,
  unitsPerBatch: toNumber(row.units_per_batch),
  laborMinutesPerBatch: toNumber(row.labor_minutes_per_batch),
  wastePct: toNumber(row.waste_pct),
  packagingCost: toNumber(row.packaging_cost),
  otherCosts: toNumber(row.other_costs),
  currentPrice: row.current_price === null ? null : toNumber(row.current_price),
  status: row.status,
  imageUrl: row.image_public_id === null ? null : `/api/core/products/${row.public_id}/image?v=${row.image_public_id}`,
  materials: materials.map(m => ({ materialId: m.material_public_id, name: m.name, unit: m.unit, quantity: toNumber(m.quantity), unitCost: toNumber(m.unit_cost) })),
  createdAt: iso(row.created_at),
  updatedAt: iso(row.updated_at)
})

export type Product = ReturnType<typeof toProduct>

const MAX_IMAGE_BYTES = 2 * 1024 * 1024

export const ProductDL = {
  async list (businessId: number): Promise<ProductRow[]> {
    return await query<ProductRow>(`${PRODUCT_SELECT} WHERE p.business_id = ? AND p.deleted_at IS NULL ORDER BY p.updated_at DESC`, [businessId])
  },
  async find (businessId: number, publicId: string): Promise<ProductRow | null> {
    return await queryOne<ProductRow>(`${PRODUCT_SELECT} WHERE p.business_id = ? AND p.public_id = ? AND p.deleted_at IS NULL`, [businessId, publicId])
  },
  async materialsFor (productIds: number[]): Promise<ProductMaterialRow[]> {
    if (productIds.length === 0) return []
    return await query<ProductMaterialRow>(
      `SELECT pm.product_id, m.public_id AS material_public_id, m.name, m.unit, pm.quantity, m.unit_cost
         FROM product_materials pm JOIN materials m ON m.id = pm.material_id AND m.deleted_at IS NULL
        WHERE pm.product_id IN (?) ORDER BY m.name`,
      [productIds]
    )
  },
  async count (businessId: number): Promise<number> {
    const row = await queryOne<{ total: number }>('SELECT COUNT(*) AS total FROM products WHERE business_id = ? AND deleted_at IS NULL', [businessId])
    return toNumber(row?.total)
  }
}

export const ProductLogic = {
  async list (businessId: number): Promise<Product[]> {
    const rows = await ProductDL.list(businessId)
    const materials = await ProductDL.materialsFor(rows.map(r => r.id))
    return rows.map(r => toProduct(r, materials.filter(m => m.product_id === r.id)))
  },

  async requireRow (businessId: number, publicId: string): Promise<ProductRow> {
    const row = await ProductDL.find(businessId, publicId)
    if (row === null) throw notFound('Ese producto no existe.')
    return row
  },

  async get (businessId: number, publicId: string): Promise<Product> {
    const row = await ProductLogic.requireRow(businessId, publicId)
    return toProduct(row, await ProductDL.materialsFor([row.id]))
  },

  /** Busca por nombre aproximado (lo usa el copiloto). */
  async findByName (businessId: number, text: string): Promise<Product | null> {
    const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    const needle = normalize(text)
    const products = await ProductLogic.list(businessId)
    return products.find(p => needle.includes(normalize(p.name)) || normalize(p.name).includes(needle)) ?? null
  },

  async create (userId: number, businessId: number, input: ProductInput): Promise<Product> {
    await PlanLogic.assertLimit(userId, 'max_products', await ProductDL.count(businessId),
      (max, plan) => `Tu plan ${plan} permite hasta ${max} productos. Sube de plan para agregar más.`)
    const categoryId = input.category === null || input.category === undefined ? null : await CatalogLogic.ensureCategory(businessId, input.category)
    const publicId = randomUUID()
    await execute(
      `INSERT INTO products (public_id, business_id, category_id, type, name, description, units_per_batch, labor_minutes_per_batch,
                             waste_pct, packaging_cost, other_costs, current_price, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [publicId, businessId, categoryId, input.type, input.name, input.description, input.unitsPerBatch, input.laborMinutesPerBatch,
        input.wastePct, input.packagingCost, input.otherCosts, input.currentPrice ?? null, input.status]
    )
    return await ProductLogic.get(businessId, publicId)
  },

  async update (businessId: number, publicId: string, input: ProductInput): Promise<Product> {
    const row = await ProductLogic.requireRow(businessId, publicId)
    const categoryId = input.category === null || input.category === undefined ? null : await CatalogLogic.ensureCategory(businessId, input.category)
    await execute(
      `UPDATE products SET category_id = ?, type = ?, name = ?, description = ?, units_per_batch = ?, labor_minutes_per_batch = ?,
              waste_pct = ?, packaging_cost = ?, other_costs = ?, current_price = ?, status = ? WHERE id = ?`,
      [categoryId, input.type, input.name, input.description, input.unitsPerBatch, input.laborMinutesPerBatch,
        input.wastePct, input.packagingCost, input.otherCosts, input.currentPrice ?? null, input.status, row.id]
    )
    return await ProductLogic.get(businessId, publicId)
  },

  async setPrice (businessId: number, publicId: string, price: number): Promise<void> {
    const row = await ProductLogic.requireRow(businessId, publicId)
    await execute('UPDATE products SET current_price = ? WHERE id = ?', [price, row.id])
  },

  async remove (businessId: number, publicId: string): Promise<void> {
    const row = await ProductLogic.requireRow(businessId, publicId)
    await execute('UPDATE products SET deleted_at = NOW(3) WHERE id = ?', [row.id])
  },

  /** Reemplaza la receta completa. Solo acepta materiales del mismo negocio. */
  async setMaterials (businessId: number, publicId: string, items: z.infer<typeof productMaterialsSchema>['items']): Promise<Product> {
    const row = await ProductLogic.requireRow(businessId, publicId)
    const ids = [...new Set(items.map(i => i.materialId))]
    const owned = ids.length === 0
      ? []
      : await query<{ id: number, public_id: string }>('SELECT id, public_id FROM materials WHERE business_id = ? AND deleted_at IS NULL AND public_id IN (?)', [businessId, ids])
    if (owned.length !== ids.length) throw badRequest('Uno de los materiales no existe.')
    const idByPublic = new Map(owned.map(m => [m.public_id, m.id]))
    // Si el mismo material viene dos veces, se suman las cantidades.
    const totals = new Map<string, number>()
    for (const item of items) totals.set(item.materialId, (totals.get(item.materialId) ?? 0) + item.quantity)
    await withTransaction(async (conn) => {
      await execute('DELETE FROM product_materials WHERE product_id = ?', [row.id], conn)
      for (const [materialId, quantity] of totals) {
        await execute('INSERT INTO product_materials (product_id, material_id, quantity) VALUES (?, ?, ?)', [row.id, idByPublic.get(materialId), quantity], conn)
      }
    })
    return await ProductLogic.get(businessId, publicId)
  },

  // ---------- Foto ----------

  /** Recibe un data URL, valida tipo real y tamaño, y reemplaza la foto anterior. */
  async setImage (businessId: number, publicId: string, dataUrl: string): Promise<Product> {
    const row = await ProductLogic.requireRow(businessId, publicId)
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
    if (match === null) throw badRequest('La foto debe ser JPG, PNG o WEBP.')
    const data = Buffer.from(match[2], 'base64')
    if (data.length > MAX_IMAGE_BYTES) throw badRequest('La foto es muy pesada (máximo 2 MB).')
    const mime = detectImageMime(data)
    if (mime === null) throw badRequest('El archivo no es una imagen válida.')

    const imagePublicId = randomUUID()
    const key = `productos/${row.public_id}/${imagePublicId}.${mime.split('/')[1]}`
    const previous = await query<{ id: number, storage_key: string }>('SELECT id, storage_key FROM product_images WHERE product_id = ?', [row.id])
    await getStorage().put(key, data)
    await execute('INSERT INTO product_images (public_id, product_id, storage_key, mime, size_bytes) VALUES (?, ?, ?, ?, ?)', [imagePublicId, row.id, key, mime, data.length])
    for (const old of previous) {
      await execute('DELETE FROM product_images WHERE id = ?', [old.id])
      await getStorage().remove(old.storage_key)
    }
    return await ProductLogic.get(businessId, publicId)
  },

  async getImage (businessId: number, publicId: string): Promise<{ data: Buffer, mime: string }> {
    const row = await ProductLogic.requireRow(businessId, publicId)
    const image = await queryOne<{ storage_key: string, mime: string }>('SELECT storage_key, mime FROM product_images WHERE product_id = ? ORDER BY id DESC LIMIT 1', [row.id])
    if (image === null) throw notFound('Este producto no tiene foto.')
    const data = await getStorage().get(image.storage_key)
    if (data === null) throw notFound('No encontramos la foto.')
    return { data, mime: image.mime }
  },

  async removeImage (businessId: number, publicId: string): Promise<void> {
    const row = await ProductLogic.requireRow(businessId, publicId)
    const images = await query<{ id: number, storage_key: string }>('SELECT id, storage_key FROM product_images WHERE product_id = ?', [row.id])
    for (const image of images) {
      await execute('DELETE FROM product_images WHERE id = ?', [image.id])
      await getStorage().remove(image.storage_key)
    }
  }
}
