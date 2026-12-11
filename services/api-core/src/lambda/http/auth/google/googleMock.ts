import { z } from 'zod'
import { badRequest, env, httpHandler, notFound, parseInput } from '@copiloto/backend-shared'
import { getGoogleProvider } from '../../../../servicesLayer/google/GoogleProvider'
import { issueMockCode } from '../../../../servicesLayer/google/MockGoogleProvider'
import { renderMockConsentPage } from '../../../../servicesLayer/google/mockConsentPage'

// Endpoints del simulador local. Responden 404 si GOOGLE_AUTH_MODE no es "mock"
// (y getGoogleProvider ya impide el modo mock fuera de local).

const flowSchema = z.object({
  state: z.string().min(20).max(200),
  nonce: z.string().min(20).max(200),
  code_challenge: z.string().min(20).max(200),
  redirect_uri: z.string()
})

function assertMockFlow (query: Record<string, string | undefined>) {
  if (env.google.mode !== 'mock' || getGoogleProvider().mode !== 'mock') throw notFound()
  const flow = parseInput(flowSchema, query)
  // Solo devuelve el código a nuestro propio callback (nunca a una URL arbitraria).
  if (flow.redirect_uri !== env.google.redirectUri) throw badRequest('redirect_uri no permitido')
  return flow
}

// GET /auth/google/mock-consent → pantalla para elegir una cuenta de prueba.
export const consent = httpHandler(async (req) => {
  const flow = assertMockFlow(req.query)
  return {
    html: renderMockConsentPage(
      { state: flow.state, nonce: flow.nonce, codeChallenge: flow.code_challenge, redirectUri: flow.redirect_uri },
      '/api/core/auth/google/mock-authorize'
    )
  }
}, { auth: 'public' })

const accountSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo inválido').max(254),
  name: z.string().trim().min(1, 'Ingresa un nombre').max(80)
})

// GET /auth/google/mock-authorize → emite el código y vuelve al callback, como haría Google.
export const authorize = httpHandler(async (req) => {
  const flow = assertMockFlow(req.query)
  const account = parseInput(accountSchema, req.query)
  const code = await issueMockCode(account, flow.nonce, flow.code_challenge)
  const params = new URLSearchParams({ code, state: flow.state })
  return { redirect: `${flow.redirect_uri}?${params.toString()}` }
}, { auth: 'public' })
