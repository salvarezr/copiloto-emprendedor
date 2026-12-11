import { type Executor, execute, getPool, query, queryOne } from '@copiloto/backend-shared'

export type FactTopic = 'perfil' | 'habilidad' | 'interes' | 'recurso' | 'objetivo' | 'preferencia' | 'decision' | 'cliente' | 'producto' | 'mercado'
export type FactStatus = 'confirmado' | 'supuesto' | 'inferido' | 'investigado'
export type FactSource = 'onboarding' | 'usuario' | 'copiloto' | 'investigacion' | 'calculo'

export interface FactRow {
  id: number
  public_id: string
  business_id: number
  topic: FactTopic
  fact_key: string
  label: string
  value_text: string
  status: FactStatus
  source: FactSource
  confidence: number | null
  updated_at: Date
}

export interface FactInput {
  publicId: string
  topic: FactTopic
  key: string
  label: string
  value: string
  status: FactStatus
  source: FactSource
  confidence?: number | null
}

export const MemoryDL = {
  async list (businessId: number, conn: Executor = getPool()): Promise<FactRow[]> {
    return await query<FactRow>('SELECT * FROM memory_facts WHERE business_id = ? ORDER BY topic, updated_at DESC', [businessId], conn)
  },

  async findByPublicId (businessId: number, publicId: string): Promise<FactRow | null> {
    return await queryOne<FactRow>('SELECT * FROM memory_facts WHERE business_id = ? AND public_id = ?', [businessId, publicId])
  },

  async findByKey (businessId: number, key: string): Promise<FactRow | null> {
    return await queryOne<FactRow>('SELECT * FROM memory_facts WHERE business_id = ? AND fact_key = ?', [businessId, key])
  },

  /**
   * Inserta o actualiza por clave. Un dato confirmado NUNCA se degrada a supuesto/inferido
   * por una escritura automática: solo el usuario puede cambiarlo.
   */
  async upsert (businessId: number, fact: FactInput, conn: Executor = getPool()): Promise<void> {
    await execute(
      `INSERT INTO memory_facts (public_id, business_id, topic, fact_key, label, value_text, status, source, confidence)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) AS nuevo
       ON DUPLICATE KEY UPDATE
         label      = IF(memory_facts.status = 'confirmado' AND nuevo.source <> 'usuario' AND nuevo.source <> 'onboarding', memory_facts.label, nuevo.label),
         value_text = IF(memory_facts.status = 'confirmado' AND nuevo.source <> 'usuario' AND nuevo.source <> 'onboarding', memory_facts.value_text, nuevo.value_text),
         status     = IF(memory_facts.status = 'confirmado' AND nuevo.source <> 'usuario' AND nuevo.source <> 'onboarding', memory_facts.status, nuevo.status),
         source     = IF(memory_facts.status = 'confirmado' AND nuevo.source <> 'usuario' AND nuevo.source <> 'onboarding', memory_facts.source, nuevo.source),
         topic      = nuevo.topic,
         confidence = nuevo.confidence`,
      [fact.publicId, businessId, fact.topic, fact.key, fact.label, fact.value, fact.status, fact.source, fact.confidence ?? null],
      conn
    )
  },

  async update (id: number, changes: { label?: string, value?: string, status?: FactStatus, source?: FactSource }): Promise<void> {
    const sets: string[] = []
    const params: unknown[] = []
    if (changes.label !== undefined) { sets.push('label = ?'); params.push(changes.label) }
    if (changes.value !== undefined) { sets.push('value_text = ?'); params.push(changes.value) }
    if (changes.status !== undefined) { sets.push('status = ?'); params.push(changes.status) }
    if (changes.source !== undefined) { sets.push('source = ?'); params.push(changes.source) }
    if (sets.length === 0) return
    await execute(`UPDATE memory_facts SET ${sets.join(', ')} WHERE id = ?`, [...params, id])
  },

  async remove (id: number): Promise<void> {
    await execute('DELETE FROM memory_facts WHERE id = ?', [id])
  }
}
