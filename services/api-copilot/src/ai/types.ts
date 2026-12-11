// Contrato común de proveedores de IA. Anthropic, OpenAI y el mock se adaptan a ESTE formato,
// así la lógica del copiloto no depende de ningún proveedor.

export type Tier = 'economico' | 'avanzado'

export type Operation = 'chat' | 'ideas' | 'contenido' | 'resumen'

export interface ToolCall {
  id: string
  name: string
  input: Record<string, unknown>
}

export interface ToolResult {
  toolCallId: string
  name: string
  /** Resultado estructurado (lo que ve el modelo). Las cifras vienen del backend. */
  output: unknown
  isError?: boolean
}

export type AIMessage =
  | { role: 'user', content: string }
  | { role: 'assistant', content: string, toolCalls?: ToolCall[] }
  | { role: 'tool', results: ToolResult[] }

export interface ToolDefinition {
  name: string
  description: string
  /** JSON Schema de la entrada. */
  inputSchema: Record<string, unknown>
}

export interface AIRequest {
  operation: Operation
  model: string
  system: string
  messages: AIMessage[]
  tools?: ToolDefinition[]
  maxTokens: number
  /**
   * Datos estructurados del turno (pantalla actual, tarea…). Los proveedores reales los reciben
   * dentro del prompt; el mock los usa directamente.
   */
  metadata?: Record<string, unknown>
}

export interface AIUsageInfo {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
}

export interface AIResponse {
  text: string
  toolCalls: ToolCall[]
  usage: AIUsageInfo
  stopReason: 'end_turn' | 'tool_use' | 'max_tokens' | 'refusal'
  /** true si no hubo llamada real a un proveedor (modo mock). */
  simulated: boolean
}

export interface AIProvider {
  readonly name: 'mock' | 'anthropic' | 'openai'
  complete: (request: AIRequest) => Promise<AIResponse>
}
