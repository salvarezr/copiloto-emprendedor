import { z } from 'zod'
import { AppError, queryOne } from '@copiloto/backend-shared'
import { BusinessLogic, PlanLogic } from '@copiloto/domain'
import { AIModelRouter } from '../ai/AIModelRouter'
import { getAIProvider } from '../ai/AIProvider'
import { SUMMARY_INSTRUCTION, SYSTEM_PROMPT } from '../ai/prompts'
import { MOCK_SUGGESTIONS } from '../ai/providers/mock/MockAIProvider'
import { ToolRegistry } from '../ai/tools/registry'
import type { AIMessage, AIUsageInfo, ToolCall, ToolResult } from '../ai/types'
import { AIConversationService, type UiBlock } from './AIConversationService'
import { AIMemoryService } from './AIMemoryService'
import { AIUsageService } from './AIUsageService'

export const messageSchema = z.object({
  text: z.string().trim().min(1, 'Escribe tu mensaje.').max(2000, 'El mensaje es muy largo (máximo 2.000 caracteres).'),
  screen: z.object({
    path: z.string().max(200).optional(),
    productId: z.string().uuid().optional()
  }).optional()
})

/** Máximo de vueltas modelo → herramientas por mensaje (control de costo y de bucles). */
const MAX_TOOL_ROUNDS = 4
const SUMMARY_EVERY = 8

export const BusinessCopilotService = {
  /** El copiloto requiere correo verificado (protección contra abuso de cuentas desechables). */
  async assertVerified (userId: number): Promise<void> {
    const row = await queryOne<{ email_verified_at: Date | null }>('SELECT email_verified_at FROM users WHERE id = ?', [userId])
    if (row?.email_verified_at === null || row === null) {
      throw new AppError(403, 'correo_no_verificado', 'Confirma tu correo para usar el copiloto. Revisa tu bandeja o pide un nuevo enlace.')
    }
  },

  async sendMessage (userId: number, conversationPublicId: string, input: z.infer<typeof messageSchema>) {
    await BusinessCopilotService.assertVerified(userId)
    const business = await BusinessLogic.requireCurrent(userId)
    const conversation = await AIConversationService.require(business.id, conversationPublicId)
    const plan = await PlanLogic.getEffectivePlan(userId)
    const route = AIModelRouter.route('chat', plan.features)
    await AIUsageService.assertCanSpend(userId, plan, route.credits)

    const history = await AIConversationService.recentHistory(conversation.id)
    const userMessage = await AIConversationService.addMessage(conversation.id, { role: 'user', content: input.text })
    await AIConversationService.setTitleIfDefault(conversation, input.text)

    const context = await AIMemoryService.buildContext(business)
    const system = [SYSTEM_PROMPT, conversation.summary !== null ? `## Resumen de la conversación\n${conversation.summary}` : '', context].filter(Boolean).join('\n\n')
    const messages: AIMessage[] = [...history, { role: 'user', content: input.text }]
    const provider = getAIProvider()
    const toolContext = { userId, business, plan, conversationId: conversation.id, screen: input.screen ?? {} }

    const usage: AIUsageInfo = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 }
    const allCalls: ToolCall[] = []
    const allResults: ToolResult[] = []
    const blocks: UiBlock[] = []
    let finalText = ''
    let simulated = false

    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const response = await provider.complete({
        operation: 'chat', model: route.model, system, messages, tools: round < MAX_TOOL_ROUNDS ? ToolRegistry.definitions() : [],
        maxTokens: route.maxTokens, metadata: { screen: input.screen ?? {} }
      })
      usage.inputTokens += response.usage.inputTokens
      usage.outputTokens += response.usage.outputTokens
      usage.cacheReadTokens += response.usage.cacheReadTokens
      simulated = response.simulated
      if (response.toolCalls.length === 0) { finalText = response.text; break }

      messages.push({ role: 'assistant', content: response.text, toolCalls: response.toolCalls })
      const { results, blocks: toolBlocks } = await ToolRegistry.executeAll(toolContext, response.toolCalls)
      allCalls.push(...response.toolCalls)
      allResults.push(...results)
      blocks.push(...toolBlocks)
      messages.push({ role: 'tool', results })
    }

    if (finalText.trim() === '') finalText = 'Listo. ¿En qué más te ayudo?'
    if (allCalls.length === 0 && blocks.length === 0) blocks.push({ type: 'suggestions', items: MOCK_SUGGESTIONS })

    const assistantMessage = await AIConversationService.addMessage(conversation.id, {
      role: 'assistant', content: finalText, toolCalls: allCalls, toolResults: allResults, blocks, model: route.model
    })
    await AIUsageService.record({ userId, businessId: business.id, conversationId: conversation.id, operation: 'chat', tier: route.tier, provider: provider.name, model: route.model, usage, credits: route.credits, simulated })
    await BusinessCopilotService.maybeSummarize(userId, business.id, conversation.id)

    const summary = await AIUsageService.summary(userId, plan)
    return { userMessage, assistantMessage, credits: summary.credits }
  },

  /** Resumen rodante para no enviar toda la historia en cada consulta. No descuenta créditos. */
  async maybeSummarize (userId: number, businessId: number, conversationId: number): Promise<void> {
    const count = await AIConversationService.countMessages(conversationId)
    if (count < SUMMARY_EVERY || count % SUMMARY_EVERY !== 0) return
    const history = await AIConversationService.recentHistory(conversationId)
    const userTopics = history.filter(m => m.role === 'user').map(m => (m as { content: string }).content.slice(0, 80))
    const route = AIModelRouter.route('resumen', [])
    const provider = getAIProvider()
    const response = await provider.complete({
      operation: 'resumen', model: route.model, system: SUMMARY_INSTRUCTION, messages: history, maxTokens: route.maxTokens,
      metadata: { task: 'resumen', fallbackSummary: `Temas recientes: ${userTopics.join(' · ')}` }
    })
    await AIConversationService.setSummary(conversationId, response.text)
    await AIUsageService.record({ userId, businessId, conversationId, operation: 'resumen', tier: route.tier, provider: provider.name, model: route.model, usage: response.usage, credits: 0, simulated: response.simulated })
  }
}
