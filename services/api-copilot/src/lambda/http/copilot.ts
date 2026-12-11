import { z } from 'zod'
import { type HttpRequest, httpHandler, parseInput, requireUser } from '@copiloto/backend-shared'
import { BusinessLogic, PlanLogic } from '@copiloto/domain'
import { AIConversationService } from '../../businessLogic/AIConversationService'
import { AIUsageService } from '../../businessLogic/AIUsageService'
import { BusinessCopilotService, messageSchema } from '../../businessLogic/BusinessCopilotService'
import { ContentService, IdeasService, contentSchema } from '../../businessLogic/GenerationServices'
import { PendingActionService } from '../../businessLogic/PendingActionService'
import { ResearchService, refSchema, researchSchema } from '../../businessLogic/ResearchService'

async function ctxOf (req: HttpRequest) {
  const user = requireUser(req)
  const [business, plan] = await Promise.all([BusinessLogic.requireCurrent(user.id), PlanLogic.getEffectivePlan(user.id)])
  return { userId: user.id, business, plan }
}
const param = (req: HttpRequest, name = 'id') => req.params[name] ?? ''

// ---------- Conversaciones ----------

export const listConversations = httpHandler(async (req) => {
  const { business } = await ctxOf(req)
  return { body: { conversations: await AIConversationService.list(business.id) } }
})

export const createConversation = httpHandler(async (req) => {
  const { userId, business } = await ctxOf(req)
  const conversation = await AIConversationService.create(business.id, userId)
  return { status: 201, body: { conversation: { publicId: conversation.public_id, title: conversation.title } } }
})

export const getConversation = httpHandler(async (req) => {
  const { business } = await ctxOf(req)
  const conversation = await AIConversationService.require(business.id, param(req))
  return { body: { conversation: { publicId: conversation.public_id, title: conversation.title }, messages: await AIConversationService.messages(conversation) } }
})

export const deleteConversation = httpHandler(async (req) => {
  const { business } = await ctxOf(req)
  await AIConversationService.remove(business.id, param(req))
  return { body: { ok: true } }
})

export const sendMessage = httpHandler(async (req) => {
  const user = requireUser(req)
  return { body: await BusinessCopilotService.sendMessage(user.id, param(req), parseInput(messageSchema, req.body)) }
})

// ---------- Acciones propuestas ----------

export const acceptAction = httpHandler(async (req) => {
  const { userId, business } = await ctxOf(req)
  return { body: await PendingActionService.accept(userId, business.id, param(req)) }
})

export const rejectAction = httpHandler(async (req) => {
  const { userId, business } = await ctxOf(req)
  return { body: await PendingActionService.reject(userId, business.id, param(req)) }
})

// ---------- Consumo ----------

export const usage = httpHandler(async (req) => {
  const user = requireUser(req)
  return { body: await AIUsageService.summary(user.id, await PlanLogic.getEffectivePlan(user.id)) }
})

// ---------- Ideas ----------

export const listIdeas = httpHandler(async (req) => ({ body: { ideas: await IdeasService.list((await ctxOf(req)).business.id) } }))

export const generateIdeas = httpHandler(async (req) => {
  const ctx = await ctxOf(req)
  await BusinessCopilotService.assertVerified(ctx.userId)
  return { body: { ideas: await IdeasService.generate(ctx) } }
})

export const setIdeaStatus = httpHandler(async (req) => {
  const { business } = await ctxOf(req)
  const { status } = parseInput(z.object({ status: z.enum(['sugerida', 'me_interesa', 'validando', 'descartada']) }), req.body)
  await IdeasService.setStatus(business.id, param(req), status)
  return { body: { ok: true } }
})

// ---------- Contenido ----------

export const listContent = httpHandler(async (req) => ({ body: { contents: await ContentService.list((await ctxOf(req)).business.id) } }))

export const generateContent = httpHandler(async (req) => {
  const ctx = await ctxOf(req)
  await BusinessCopilotService.assertVerified(ctx.userId)
  return { body: { content: await ContentService.generate(ctx, parseInput(contentSchema, req.body)) } }
})

export const deleteContent = httpHandler(async (req) => {
  await ContentService.remove((await ctxOf(req)).business.id, param(req))
  return { body: { ok: true } }
})

// ---------- Investigación de mercado ----------

export const listResearch = httpHandler(async (req) => ({ body: { research: await ResearchService.list((await ctxOf(req)).business.id) } }))

export const createResearch = httpHandler(async (req) => {
  const { business } = await ctxOf(req)
  const id = await ResearchService.create(business.id, parseInput(researchSchema, req.body))
  return { status: 201, body: { research: await ResearchService.get(business.id, id) } }
})

export const getResearch = httpHandler(async (req) => {
  const { business } = await ctxOf(req)
  return { body: { research: await ResearchService.get(business.id, param(req)) } }
})

export const deleteResearch = httpHandler(async (req) => {
  await ResearchService.remove((await ctxOf(req)).business.id, param(req))
  return { body: { ok: true } }
})

export const addRef = httpHandler(async (req) => {
  const { business } = await ctxOf(req)
  await ResearchService.addRef(business.id, param(req), parseInput(refSchema, req.body))
  return { status: 201, body: { research: await ResearchService.get(business.id, param(req)) } }
})

export const updateRef = httpHandler(async (req) => {
  const { business } = await ctxOf(req)
  const input = parseInput(z.object({ isComparable: z.boolean(), reason: z.string().trim().max(300).nullable().optional() }), req.body)
  await ResearchService.setComparable(business.id, param(req), param(req, 'refId'), input.isComparable, input.reason ?? null)
  return { body: { research: await ResearchService.get(business.id, param(req)) } }
})

export const removeRef = httpHandler(async (req) => {
  const { business } = await ctxOf(req)
  await ResearchService.removeRef(business.id, param(req), param(req, 'refId'))
  return { body: { research: await ResearchService.get(business.id, param(req)) } }
})

export const searchResearch = httpHandler(async (req) => {
  const { userId, plan, business } = await ctxOf(req)
  const result = await ResearchService.search(userId, plan, business.id, param(req))
  return { body: { ...result, research: await ResearchService.get(business.id, param(req)) } }
})
