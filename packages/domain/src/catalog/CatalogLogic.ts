import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { conflict, execute, notFound, query, queryOne, withTransaction } from '@copiloto/backend-shared'
import { clp, iso, optionalText, toNumber } from '../shared'

// Catálogos del negocio: proveedores, categorías, materiales, gastos fijos y canales de venta.
// Todas las consultas filtran por business_id (que viene de la sesión, nunca del cliente).

// ---------- Proveedores ----------

export const supplierSchema = z.object({
  name: z.string().trim().min(2, 'Ingresa el nombre del proveedor.').max(120),
  contact: optionalText(200),
  notes: optionalText(500)
})

interface SupplierRow { id: number, public_id: string, name: string, contact: string | null, notes: string | null }
const toSupplier = (r: SupplierRow) => ({ publicId: r.public_id, name: r.name, contact: r.contact, notes: r.notes })
export type Supplier = ReturnType<typeof toSupplier>

// ---------- Materiales ----------

export const UNITS = ['unidad', 'g', 'kg', 'ml', 'l', 'cm', 'm', 'hoja', 'paquete'] as const

export const materialSchema = z.object({
  name: z.string().trim().min(2, 'Ingresa el nombre del material.').max(120),
  unit: z.enum(UNITS, { errorMap: () => ({ message: 'Elige una unidad.' }) }),
  purchaseQty: z.coerce.number().positive('La cantidad comprada debe ser mayor a 0.').max(1_000_000),
  purchaseCost: clp('Lo que pagaste', 50_000_000),
  supplierId: z.string().uuid().nullable().optional()
})

interface MaterialRow {
  id: number
  public_id: string
  name: string
  unit: string
  purchase_qty: number
  purchase_cost: number
  unit_cost: number
  supplier_public_id: string | null
  supplier_name: string | null
  used_in: number
  previous_unit_cost: number | null
  updated_at: Date
}

const toMaterial = (r: MaterialRow) => ({
  publicId: r.public_id,
  name: r.name,
  unit: r.unit,
  purchaseQty: toNumber(r.purchase_qty),
  purchaseCost: toNumber(r.purchase_cost),
  unitCost: toNumber(r.unit_cost),
  previousUnitCost: r.previous_unit_cost === null ? null : toNumber(r.previous_unit_cost),
  supplier: r.supplier_public_id === null ? null : { publicId: r.supplier_public_id, name: r.supplier_name ?? '' },
  usedIn: toNumber(r.used_in),
  updatedAt: iso(r.updated_at)
})
export type Material = ReturnType<typeof toMaterial>

const MATERIAL_SELECT = `
  SELECT m.*, s.public_id AS supplier_public_id, s.name AS supplier_name,
         (SELECT COUNT(*) FROM product_materials pm JOIN products p ON p.id = pm.product_id AND p.deleted_at IS NULL WHERE pm.material_id = m.id) AS used_in,
         (SELECT h.unit_cost FROM material_price_history h WHERE h.material_id = m.id ORDER BY h.recorded_at DESC, h.id DESC LIMIT 1 OFFSET 1) AS previous_unit_cost
    FROM materials m LEFT JOIN suppliers s ON s.id = m.supplier_id`

// ---------- Gastos fijos y canales ----------

export const fixedCostsSchema = z.object({
  items: z.array(z.object({
    name: z.string().trim().min(2, 'Ponle nombre al gasto.').max(120),
    monthlyAmount: clp('Monto mensual', 100_000_000)
  })).max(30, 'Máximo 30 gastos.')
})

export const channelsSchema = z.object({
  items: z.array(z.object({
    name: z.string().trim().min(2, 'Ponle nombre al canal.').max(80),
    commissionPct: z.coerce.number().min(0).max(80, 'La comisión no puede superar 80%.'),
    fixedFee: clp('Cargo fijo', 1_000_000),
    isDefault: z.boolean().default(false)
  })).max(15, 'Máximo 15 canales.')
})

interface ChannelRow { id: number, public_id: string, name: string, commission_pct: number, fixed_fee: number, is_default: number }
export const toChannel = (r: ChannelRow) => ({ publicId: r.public_id, name: r.name, commissionPct: toNumber(r.commission_pct), fixedFee: toNumber(r.fixed_fee), isDefault: r.is_default === 1 })
export type Channel = ReturnType<typeof toChannel>

export const CatalogLogic = {
  // Proveedores
  async listSuppliers (businessId: number): Promise<Supplier[]> {
    return (await query<SupplierRow>('SELECT * FROM suppliers WHERE business_id = ? ORDER BY name', [businessId])).map(toSupplier)
  },
  async createSupplier (businessId: number, input: z.infer<typeof supplierSchema>): Promise<Supplier> {
    const publicId = randomUUID()
    await execute('INSERT INTO suppliers (public_id, business_id, name, contact, notes) VALUES (?, ?, ?, ?, ?)', [publicId, businessId, input.name, input.contact, input.notes])
    return { publicId, name: input.name, contact: input.contact, notes: input.notes }
  },
  async updateSupplier (businessId: number, publicId: string, input: z.infer<typeof supplierSchema>): Promise<void> {
    const res = await execute('UPDATE suppliers SET name = ?, contact = ?, notes = ? WHERE business_id = ? AND public_id = ?', [input.name, input.contact, input.notes, businessId, publicId])
    if (res.affectedRows === 0) throw notFound('Ese proveedor no existe.')
  },
  async removeSupplier (businessId: number, publicId: string): Promise<void> {
    await execute('DELETE FROM suppliers WHERE business_id = ? AND public_id = ?', [businessId, publicId])
  },

  // Categorías
  async listCategories (businessId: number) {
    return (await query<{ public_id: string, name: string }>('SELECT public_id, name FROM product_categories WHERE business_id = ? ORDER BY name', [businessId]))
      .map(r => ({ publicId: r.public_id, name: r.name }))
  },
  /** Idempotente por nombre. */
  async ensureCategory (businessId: number, name: string): Promise<number> {
    const clean = name.trim().slice(0, 80)
    await execute('INSERT IGNORE INTO product_categories (public_id, business_id, name) VALUES (?, ?, ?)', [randomUUID(), businessId, clean])
    const row = await queryOne<{ id: number }>('SELECT id FROM product_categories WHERE business_id = ? AND name = ?', [businessId, clean])
    if (row === null) throw new Error('Categoría no encontrada tras crearla')
    return row.id
  },

  // Materiales
  async listMaterials (businessId: number): Promise<Material[]> {
    return (await query<MaterialRow>(`${MATERIAL_SELECT} WHERE m.business_id = ? AND m.deleted_at IS NULL ORDER BY m.name`, [businessId])).map(toMaterial)
  },
  async getMaterial (businessId: number, publicId: string): Promise<Material> {
    const row = await queryOne<MaterialRow>(`${MATERIAL_SELECT} WHERE m.business_id = ? AND m.public_id = ? AND m.deleted_at IS NULL`, [businessId, publicId])
    if (row === null) throw notFound('Ese material no existe.')
    return toMaterial(row)
  },
  async resolveSupplierId (businessId: number, supplierPublicId: string | null | undefined): Promise<number | null> {
    if (supplierPublicId === null || supplierPublicId === undefined) return null
    const row = await queryOne<{ id: number }>('SELECT id FROM suppliers WHERE business_id = ? AND public_id = ?', [businessId, supplierPublicId])
    if (row === null) throw notFound('Ese proveedor no existe.')
    return row.id
  },
  async createMaterial (businessId: number, input: z.infer<typeof materialSchema>): Promise<Material> {
    const supplierId = await CatalogLogic.resolveSupplierId(businessId, input.supplierId)
    const publicId = randomUUID()
    const unitCost = input.purchaseCost / input.purchaseQty
    await withTransaction(async (conn) => {
      const res = await execute(
        'INSERT INTO materials (public_id, business_id, supplier_id, name, unit, purchase_qty, purchase_cost, unit_cost) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [publicId, businessId, supplierId, input.name, input.unit, input.purchaseQty, input.purchaseCost, unitCost], conn
      )
      await execute('INSERT INTO material_price_history (material_id, unit_cost) VALUES (?, ?)', [res.insertId, unitCost], conn)
    })
    return await CatalogLogic.getMaterial(businessId, publicId)
  },
  /** Si cambia el costo, queda en el historial (para detectar alzas de insumos). */
  async updateMaterial (businessId: number, publicId: string, input: z.infer<typeof materialSchema>): Promise<Material> {
    const current = await queryOne<{ id: number, unit_cost: number }>('SELECT id, unit_cost FROM materials WHERE business_id = ? AND public_id = ? AND deleted_at IS NULL', [businessId, publicId])
    if (current === null) throw notFound('Ese material no existe.')
    const supplierId = await CatalogLogic.resolveSupplierId(businessId, input.supplierId)
    const unitCost = input.purchaseCost / input.purchaseQty
    await withTransaction(async (conn) => {
      await execute(
        'UPDATE materials SET supplier_id = ?, name = ?, unit = ?, purchase_qty = ?, purchase_cost = ?, unit_cost = ? WHERE id = ?',
        [supplierId, input.name, input.unit, input.purchaseQty, input.purchaseCost, unitCost, current.id], conn
      )
      if (Math.abs(toNumber(current.unit_cost) - unitCost) > 0.0001) {
        await execute('INSERT INTO material_price_history (material_id, unit_cost) VALUES (?, ?)', [current.id, unitCost], conn)
      }
    })
    return await CatalogLogic.getMaterial(businessId, publicId)
  },
  async removeMaterial (businessId: number, publicId: string): Promise<void> {
    const material = await CatalogLogic.getMaterial(businessId, publicId)
    if (material.usedIn > 0) throw conflict(`Este material se usa en ${material.usedIn} producto(s). Quítalo de ellos antes de eliminarlo.`)
    await execute('UPDATE materials SET deleted_at = NOW(3) WHERE business_id = ? AND public_id = ?', [businessId, publicId])
  },

  // Gastos fijos
  async listFixedCosts (businessId: number) {
    const rows = await query<{ public_id: string, name: string, monthly_amount: number }>('SELECT public_id, name, monthly_amount FROM fixed_costs WHERE business_id = ? ORDER BY id', [businessId])
    const items = rows.map(r => ({ publicId: r.public_id, name: r.name, monthlyAmount: toNumber(r.monthly_amount) }))
    return { items, total: items.reduce((sum, i) => sum + i.monthlyAmount, 0) }
  },
  async replaceFixedCosts (businessId: number, input: z.infer<typeof fixedCostsSchema>) {
    await withTransaction(async (conn) => {
      await execute('DELETE FROM fixed_costs WHERE business_id = ?', [businessId], conn)
      for (const item of input.items) {
        await execute('INSERT INTO fixed_costs (public_id, business_id, name, monthly_amount) VALUES (?, ?, ?, ?)', [randomUUID(), businessId, item.name, item.monthlyAmount], conn)
      }
    })
    return await CatalogLogic.listFixedCosts(businessId)
  },

  // Canales de venta
  async listChannels (businessId: number): Promise<Channel[]> {
    return (await query<ChannelRow>('SELECT * FROM sales_channels WHERE business_id = ? ORDER BY is_default DESC, id', [businessId])).map(toChannel)
  },
  async replaceChannels (businessId: number, input: z.infer<typeof channelsSchema>): Promise<Channel[]> {
    let defaultSeen = false
    await withTransaction(async (conn) => {
      await execute('DELETE FROM sales_channels WHERE business_id = ?', [businessId], conn)
      for (const item of input.items) {
        const isDefault = item.isDefault && !defaultSeen
        if (isDefault) defaultSeen = true
        await execute(
          'INSERT INTO sales_channels (public_id, business_id, name, commission_pct, fixed_fee, is_default) VALUES (?, ?, ?, ?, ?, ?)',
          [randomUUID(), businessId, item.name, item.commissionPct, item.fixedFee, isDefault ? 1 : 0], conn
        )
      }
    })
    return await CatalogLogic.listChannels(businessId)
  }
}
