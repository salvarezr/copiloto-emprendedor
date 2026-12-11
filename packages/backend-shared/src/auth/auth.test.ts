import { describe, expect, it } from 'vitest'
import { SignJWT } from 'jose'
import { hashPassword, verifyPassword } from './password'
import { signAccessToken, verifyAccessToken } from './jwt'
import { generateToken, hashToken } from './tokens'
import { parseCookies, serializeCookie } from '../http/cookies'

describe('password', () => {
  it('verifica la contraseña correcta y rechaza la incorrecta', async () => {
    const hash = await hashPassword('Velas-de-soya-2026')
    expect(hash.startsWith('scrypt$')).toBe(true)
    expect(await verifyPassword('Velas-de-soya-2026', hash)).toBe(true)
    expect(await verifyPassword('velas-de-soya-2026', hash)).toBe(false)
  })

  it('genera hashes distintos para la misma contraseña (salt)', async () => {
    expect(await hashPassword('igual1234')).not.toBe(await hashPassword('igual1234'))
  })

  it('rechaza hashes con formato desconocido', async () => {
    expect(await verifyPassword('x', 'md5$abc')).toBe(false)
  })
})

describe('jwt de acceso', () => {
  it('firma y verifica', async () => {
    const token = await signAccessToken({ id: 7, publicId: 'abc-123', role: 'admin' })
    expect(await verifyAccessToken(token)).toEqual({ id: 7, publicId: 'abc-123', role: 'admin' })
  })

  it('rechaza un token alterado', async () => {
    const token = await signAccessToken({ id: 7, publicId: 'abc-123', role: 'user' })
    const [h, p, s] = token.split('.')
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, 'base64url').toString()), role: 'admin' })).toString('base64url')
    await expect(verifyAccessToken(`${h}.${forged}.${s}`)).rejects.toThrow()
  })

  it('rechaza un token firmado con otra clave', async () => {
    const other = await new SignJWT({ uid: 1, role: 'admin' })
      .setProtectedHeader({ alg: 'HS256' }).setSubject('x').setIssuer('copiloto').setAudience('copiloto-web')
      .setExpirationTime('5m').sign(new TextEncoder().encode('otra-clave-distinta-de-al-menos-32-caracteres'))
    await expect(verifyAccessToken(other)).rejects.toThrow()
  })
})

describe('tokens y cookies', () => {
  it('genera tokens únicos y hash sha256 estable', () => {
    const a = generateToken()
    expect(a).not.toBe(generateToken())
    expect(hashToken(a)).toHaveLength(64)
    expect(hashToken(a)).toBe(hashToken(a))
  })

  it('serializa y parsea cookies', () => {
    const cookie = serializeCookie('ce_at', 'valor con espacio', { maxAgeSeconds: 60, path: '/' })
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('SameSite=Lax')
    expect(parseCookies('ce_at=valor%20con%20espacio; otra=1')).toEqual({ ce_at: 'valor con espacio', otra: '1' })
  })
})
