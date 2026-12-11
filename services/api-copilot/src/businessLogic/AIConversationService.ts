import { randomUUID } from 'node:crypto'
import { execute, notFound, query, queryOne } from '@copiloto/backend-shared'
import { iso } from '@copiloto/domain'
import type { AIMessage, ToolCall, ToolResult } from '../ai/types'

export interface ConversationRow {
  id: number
  public_id: string
  business_id: number
  title: string
  summary: string | null
  last_message_at: Date | null
  created_at: Date
}

interface MessageRow {
  id: number
  public_id: string
  role: 'user' | 'assistant'
  content: string
  tool_calls: ToolCall[] | null
  ui_blocks: UiBlock[] | null
  created_at: Date
}

/** Bloques visuales que acompañan una respuesta. Se arman con resultados de herramientas, no con texto del modelo. */
export type UiBlock =
  | { type: 'price', data: Record<string, unknown> }
  | { type: 'action', actionId: string, kind: string, title: string, description: string, status: 'pendiente' | 'aceptada' | 'rechazada' }
  | { type: 'content', data: { contentId: string, contentType: string, body: string, product: string | null } }
  | { type: 'ideas', data: { ideas: Array<Record<string, unknown>> } }
  | { type: 'insights', data: { insights: Array<Record<string, unknown>> } }
  | { type: 'research', data: Record<string, unknown> }
  | { type: 'suggestions', items: string[] }

const HISTORY_LIMIT = 10

export const toPublicMessage = (m: MessageRow) => ({
  publicId: m.public_id,
  role: m.role,
  content: m.content,
  blocks: m.ui_blocks ?? [],
  createdAt: iso(m.created_at)
})

export type PublicMessage = ReturnType<typeof toPublicMessage>

export const AIConversationService = {
  async list (businessId: number) {
    const rows = await query<ConversationRow & { message_count: number }>(
      `SELECT c.*, (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
         FROM conversations c WHERE c.business_id = ? ORDER BY COALESCE(c.last_message_at, c.created_at) DESC LIMIT 100`,
      [businessId]
    )
    return rows.map(r => ({ publicId: r.public_id, title: r.title, messageCount: Number(r.message_count), lastMessageAt: iso(r.last_message_at ?? r.created_at) }))
  },

  async create (businessId: number, userId: number, title = 'Nueva conversación'): Promise<ConversationRow> {
    const publicId = randomUUID()
    await execute('INSERT INTO conversations (public_id, business_id, user_id, title) VALUES (?, ?, ?, ?)', [publicId, businessId, userId, title.slice(0, 120)])
    return await AIConversationService.require(businessId, publicId)
  },

  async require (businessId: number, publicId: string): Promise<ConversationRow> {
    const row = await queryOne<ConversationRow>('SELECT * FROM conversations WHERE business_id = ? AND public_id = ?', [businessId, publicId])
    if (row === null) throw notFound('Esa conversación no existe.')
    return row
  },

  async remove (businessId: number, publicId: string): Promise<void> {
    const row = await AIConversationService.require(businessId, publicId)
    await execute('DELETE FROM conversations WHERE id = ?', [row.id])
  },

  /** Mensajes con el estado actual de las acciones propuestas (pueden haberse resuelto después). */
  async messages (conversation: ConversationRow): Promise<PublicMessage[]> {
    const rows = await query<MessageRow>('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id', [conversation.id])
    const actions = await query<{ public_id: string, status: 'pendiente' | 'aceptada' | 'rechazada' }>(
      'SELECT public_id, status FROM pending_actions WHERE conversation_id = ?', [conversation.id]
    )
    const status = new Map(actions.map(a => [a.public_id, a.status]))
    return rows.map(r => toPublicMessage({
      ...r,
      ui_blocks: (r.ui_blocks ?? []).map(b => (b.type === 'action' ? { ...b, status: status.get(b.actionId) ?? b.status } : b))
    }))
  },

  /** Historial reciente para el modelo (solo texto; los datos frescos van en el contexto). */
  async recentHistory (conversationId: number): Promise<AIMessage[]> {
    const rows = await query<{ role: 'user' | 'assistant', content: string }>(
      'SELECT role, content FROM (SELECT id, role, content FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT ?) t ORDER BY id',
      [conversationId, HISTORY_LIMIT]
    )
    return rows.filter(r => r.content.trim() !== '').map(r => ({ role: r.role, content: r.content }))
  },

  async addMessage (conversationId: number, message: { role: 'user' | 'assistant', content: string, toolCalls?: ToolCall[], toolResults?: ToolResult[], blocks?: UiBlock[], model?: string }): Promise<PublicMessage> {
    const publicId = randomUUID()
    await execute(
      'INSERT INTO messages (public_id, conversation_id, role, content, tool_calls, tool_results, ui_blocks, model) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [publicId, conversationId, message.role, message.content,
        message.toolCalls !== undefined && message.toolCalls.length > 0 ? JSON.stringify(message.toolCalls) : null,
        message.toolResults !== undefined && message.toolResults.length > 0 ? JSON.stringify(message.toolResults) : null,
        message.blocks !== undefined && message.blocks.length > 0 ? JSON.stringify(message.blocks) : null,
        message.model ?? null]
    )
    await execute('UPDATE conversations SET last_message_at = NOW(3) WHERE id = ?', [conversationId])
    const row = await queryOne<MessageRow>('SELECT * FROM messages WHERE public_id = ?', [publicId])
    if (row === null) throw new Error('Mensaje no encontrado tras guardarlo')
    return toPublicMessage(row)
  },

  async setTitleIfDefault (conversation: ConversationRow, firstUserText: string): Promise<void> {
    if (conversation.title !== 'Nueva conversación') return
    const title = firstUserText.trim().replace(/\s+/g, ' ').slice(0, 60)
    await execute('UPDATE conversations SET title = ? WHERE id = ?', [title.length < firstUserText.trim().length ? `${title}…` : title, conversation.id])
  },

  async countMessages (conversationId: number): Promise<number> {
    const row = await queryOne<{ total: number }>('SELECT COUNT(*) AS total FROM messages WHERE conversation_id = ?', [conversationId])
    return Number(row?.total ?? 0)
  },

  async setSummary (conversationId: number, summary: string): Promise<void> {
    await execute('UPDATE conversations SET summary = ? WHERE id = ?', [summary.slice(0, 2000), conversationId])
  }
}
