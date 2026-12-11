import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { notFound } from '@copiloto/backend-shared'
import { iso } from '../shared'
import { type FactRow, type FactSource, type FactStatus, type FactTopic, MemoryDL } from './MemoryDL'

export const TOPICS = ['perfil', 'habilidad', 'interes', 'recurso', 'objetivo', 'preferencia', 'decision', 'cliente', 'producto', 'mercado'] as const

export const factCreateSchema = z.object({
  topic: z.enum(TOPICS),
  label: z.string().trim().min(2, 'Ponle un nombre al dato.').max(120),
  value: z.string().trim().min(1, 'Escribe el dato.').max(1000)
})

export const factUpdateSchema = z.object({
  label: z.string().trim().min(2).max(120).optional(),
  value: z.string().trim().min(1, 'Escribe el dato.').max(1000).optional(),
  confirm: z.boolean().optional()
})

export interface PublicFact {
  publicId: string
  topic: FactTopic
  key: string
  label: string
  value: string
  status: FactStatus
  source: FactSource
  confidence: number | null
  updatedAt: string | null
}

export const toPublicFact = (row: FactRow): PublicFact => ({
  publicId: row.public_id,
  topic: row.topic,
  key: row.fact_key,
  label: row.label,
  value: row.value_text,
  status: row.status,
  source: row.source,
  confidence: row.confidence === null ? null : Number(row.confidence),
  updatedAt: iso(row.updated_at)
})

const slug = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60)

export const MemoryLogic = {
  async list (businessId: number): Promise<PublicFact[]> {
    return (await MemoryDL.list(businessId)).map(toPublicFact)
  },

  /** Lo escribe el usuario: siempre queda confirmado. */
  async create (businessId: number, input: z.infer<typeof factCreateSchema>): Promise<PublicFact> {
    let key = `usuario_${slug(input.label)}`
    if (await MemoryDL.findByKey(businessId, key) !== null) key = `${key}_${Date.now().toString(36)}`
    await MemoryDL.upsert(businessId, { publicId: randomUUID(), topic: input.topic, key, label: input.label, value: input.value, status: 'confirmado', source: 'usuario' })
    const row = await MemoryDL.findByKey(businessId, key)
    if (row === null) throw notFound()
    return toPublicFact(row)
  },

  /** Corregir o confirmar un dato. Cualquier edición del usuario lo deja confirmado. */
  async update (businessId: number, publicId: string, input: z.infer<typeof factUpdateSchema>): Promise<PublicFact> {
    const row = await MemoryDL.findByPublicId(businessId, publicId)
    if (row === null) throw notFound('Ese dato ya no existe.')
    const edited = input.label !== undefined || input.value !== undefined
    await MemoryDL.update(row.id, {
      label: input.label,
      value: input.value,
      ...(edited || input.confirm === true ? { status: 'confirmado' as const, source: 'usuario' as const } : {})
    })
    const updated = await MemoryDL.findByPublicId(businessId, publicId)
    if (updated === null) throw notFound()
    return toPublicFact(updated)
  },

  async remove (businessId: number, publicId: string): Promise<void> {
    const row = await MemoryDL.findByPublicId(businessId, publicId)
    if (row === null) throw notFound('Ese dato ya no existe.')
    await MemoryDL.remove(row.id)
  },

  /** Para el copiloto: escribe como inferido/supuesto; nunca pisa lo confirmado. */
  async propose (businessId: number, fact: { topic: FactTopic, key: string, label: string, value: string, status: 'inferido' | 'supuesto' | 'investigado', source: FactSource, confidence?: number }): Promise<void> {
    await MemoryDL.upsert(businessId, { publicId: randomUUID(), ...fact })
  }
}
