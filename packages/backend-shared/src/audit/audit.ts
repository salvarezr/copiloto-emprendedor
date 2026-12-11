import { type Executor, execute, getPool } from '../db/pool'
import { logger } from '../log/logger'

export interface AuditEntry {
  userId: number | null
  actor: 'usuario' | 'admin' | 'sistema'
  action: string
  entity?: string
  entityId?: string
  meta?: Record<string, unknown>
  ip?: string
}

/** Registra operaciones relevantes. Un fallo de auditoría se loguea pero no corta la operación. */
export async function audit (entry: AuditEntry, conn: Executor = getPool()): Promise<void> {
  try {
    await execute(
      'INSERT INTO audit_logs (user_id, actor, action, entity, entity_id, meta, ip) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        entry.userId,
        entry.actor,
        entry.action,
        entry.entity ?? null,
        entry.entityId ?? null,
        entry.meta !== undefined ? JSON.stringify(entry.meta) : null,
        entry.ip ?? null
      ],
      conn
    )
  } catch (err) {
    logger.error('No se pudo registrar auditoría', { err, action: entry.action })
  }
}
