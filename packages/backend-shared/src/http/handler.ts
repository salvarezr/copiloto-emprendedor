import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda'
import { ACCESS_COOKIE } from '../auth/sessionCookies'
import { type AuthUser, verifyAccessToken } from '../auth/jwt'
import { env } from '../config/env'
import { logger } from '../log/logger'
import { parseCookies } from './cookies'
import { AppError, badRequest, forbidden, unauthorized } from './errors'

export interface HttpRequest {
  body: unknown
  /** Cuerpo tal cual llegó (para validar firmas de webhooks). */
  rawBody: string
  query: Record<string, string | undefined>
  params: Record<string, string | undefined>
  headers: Record<string, string>
  cookies: Record<string, string>
  ip: string
  userAgent: string
  /** Presente siempre que auth sea 'user' o 'admin'. */
  user: AuthUser | null
}

export interface HttpResult {
  status?: number
  body?: unknown
  cookies?: string[]
  /** Redirige (302 por defecto) a esta URL. */
  redirect?: string
  /** Responde HTML en vez de JSON (páginas simples del backend, como el simulador de Google). */
  html?: string
  /** Respuesta binaria (ej: fotos de productos). */
  binary?: { data: Buffer, contentType: string, maxAgeSeconds?: number }
}

/** 'user' es el valor por defecto: todo endpoint es privado salvo que se declare lo contrario. */
export type AuthMode = 'public' | 'user' | 'admin'

const BASE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin'
}

const HTML_CSP = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"

function respond (status: number, body: unknown, cookies?: string[], extra: { redirect?: string, html?: string } = {}): APIGatewayProxyResult {
  const headers: Record<string, string> = { ...BASE_HEADERS }
  let payload = JSON.stringify(body)
  if (extra.html !== undefined) {
    headers['Content-Type'] = 'text/html; charset=utf-8'
    headers['Content-Security-Policy'] = HTML_CSP
    payload = extra.html
  }
  if (extra.redirect !== undefined) {
    headers.Location = extra.redirect
    payload = ''
  }

  const hasCookies = cookies !== undefined && cookies.length > 0
  // serverless-offline 13 no soporta Set-Cookie con atributos (Path, HttpOnly…): Hapi los rechaza.
  // Solo en local se envían como X-Set-Cookie-N y el proxy de Vite los convierte en Set-Cookie.
  // En AWS (y en tests) sale el Set-Cookie estándar.
  if (hasCookies && env.stage === 'local') {
    cookies.forEach((cookie, index) => { headers[`X-Set-Cookie-${index}`] = cookie })
    return { statusCode: status, headers, body: payload }
  }
  return {
    statusCode: status,
    headers,
    multiValueHeaders: hasCookies ? { 'Set-Cookie': cookies } : undefined,
    body: payload
  }
}

function lowercaseHeaders (headers: APIGatewayProxyEvent['headers']): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(headers ?? {})) {
    if (value !== undefined) result[key.toLowerCase()] = value
  }
  return result
}

function rawBodyOf (event: APIGatewayProxyEvent): string {
  if (event.body === null || event.body === '') return ''
  return event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body
}

function parseBody (raw: string): unknown {
  if (raw === '') return {}
  try {
    return JSON.parse(raw)
  } catch {
    throw badRequest('El cuerpo de la solicitud no es JSON válido.')
  }
}

/** Requiere un usuario autenticado. Para usar dentro de handlers con auth 'user' o 'admin'. */
export function requireUser (req: HttpRequest): AuthUser {
  if (req.user === null) throw unauthorized()
  return req.user
}

export function httpHandler (fn: (req: HttpRequest) => Promise<HttpResult>, options: { auth?: AuthMode, parseJson?: boolean } = {}) {
  const mode = options.auth ?? 'user'
  return async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
    const started = Date.now()
    try {
      const headers = lowercaseHeaders(event.headers)
      const cookies = parseCookies(headers.cookie)

      let user: AuthUser | null = null
      const token = cookies[ACCESS_COOKIE]
      if (token !== undefined && token !== '') {
        user = await verifyAccessToken(token).catch(() => null)
      }
      if (mode !== 'public' && user === null) throw unauthorized()
      if (mode === 'admin' && user?.role !== 'admin') throw forbidden()

      const rawBody = rawBodyOf(event)
      const req: HttpRequest = {
        body: options.parseJson === false ? rawBody : parseBody(rawBody),
        rawBody,
        query: event.queryStringParameters ?? {},
        params: event.pathParameters ?? {},
        headers,
        cookies,
        ip: event.requestContext?.identity?.sourceIp ?? '0.0.0.0',
        userAgent: (headers['user-agent'] ?? '').slice(0, 255),
        user
      }
      const result = await fn(req)
      if (result.binary !== undefined) {
        return {
          statusCode: result.status ?? 200,
          headers: {
            'Content-Type': result.binary.contentType,
            'Cache-Control': `private, max-age=${result.binary.maxAgeSeconds ?? 0}`,
            'X-Content-Type-Options': 'nosniff'
          },
          body: result.binary.data.toString('base64'),
          isBase64Encoded: true
        }
      }
      const status = result.status ?? (result.redirect !== undefined ? 302 : 200)
      return respond(status, result.body ?? { ok: true }, result.cookies, { redirect: result.redirect, html: result.html })
    } catch (err) {
      if (err instanceof AppError) {
        return respond(err.status, { error: { code: err.code, message: err.message, details: err.details } })
      }
      logger.error('Error no controlado', { err, path: event.path, method: event.httpMethod, ms: Date.now() - started })
      return respond(500, { error: { code: 'error_interno', message: 'Ocurrió un error inesperado. Intenta de nuevo en unos minutos.' } })
    }
  }
}
