import type { APIGatewayProxyEvent } from 'aws-lambda'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closePool, execute, queryOne, signAccessToken } from '@copiloto/backend-shared'
import { createTestUser } from '@copiloto/domain/src/testing'
import { runMigrations, runSeed } from '../../../../db/scripts/lib'
import { metrics as metricsHandler } from '../lambda/http/admin/admin'
import { AdminLogic } from './AdminLogic'

async function subscribe (userId: number, planCode: string, status: string, extra = '') {
  const plan = await queryOne<{ id: number }>('SELECT id FROM plans WHERE code = ?', [planCode])
  await execute(
    `INSERT INTO subscriptions (public_id, user_id, plan_id, status, provider, current_period_start, current_period_end${extra === '' ? '' : ', canceled_at'})
     VALUES (?, ?, ?, ?, ?, NOW(3), NOW(3) + INTERVAL 20 DAY${extra === '' ? '' : ', NOW(3) - INTERVAL 2 DAY'})`,
    [randomUUID(), userId, plan?.id, status, status === 'trial' ? 'trial' : 'mock']
  )
}

function event (cookie: string): APIGatewayProxyEvent {
  return {
    body: null, headers: { Cookie: cookie }, multiValueHeaders: {}, httpMethod: 'GET', isBase64Encoded: false, path: '/', pathParameters: null,
    queryStringParameters: null, multiValueQueryStringParameters: null, stageVariables: null, resource: '/',
    requestContext: { identity: { sourceIp: '1.1.1.1' } } as APIGatewayProxyEvent['requestContext']
  }
}

beforeAll(async () => {
  await runMigrations({ reset: true, log: () => {} })
  await runSeed({ log: () => {} })
})
afterAll(async () => { await closePool() })

describe('panel de administración', () => {
  it('calcula MRR, conversión, churn y margen con costo de IA', async () => {
    const paying = await createTestUser('paga')
    const trial = await createTestUser('prueba')
    const canceled = await createTestUser('se_fue')
    await subscribe(paying.id, 'emprende', 'activa')
    await subscribe(trial.id, 'crece', 'trial')
    await subscribe(canceled.id, 'emprende', 'cancelada', 'cancel')
    // US$ 1 de IA en el mes (1.000.000 micro-dólares).
    await execute("INSERT INTO ai_usage (user_id, operation, tier, provider, model, credits, cost_usd_micros, simulated) VALUES (?, 'chat', 'economico', 'mock', 'mock', 1, 1000000, 1)", [paying.id])
    await AdminLogic.updateSettings(1, { usd_clp: 1000, payment_fee_pct: 3.5 })

    const m = await AdminLogic.metrics()
    expect(m.revenue.mrrGross).toBe(6990)
    expect(m.revenue.mrrNet).toBe(5874)
    expect(m.subscriptions).toMatchObject({ paying: 1, trials: 1, canceled30: 1 })
    expect(m.churnPct).toBe(50)
    expect(m.ai.costClp30).toBe(1000)
    // 5.874 − 3,5% de 6.990 (245) − 1.000 de IA = 4.629
    expect(m.margin).toMatchObject({ paymentFees: 245, aiCostClp: 1000, estimated: 4629 })
    expect(m.ai.simulated).toBe(true)
  })

  it('edita un plan y lo deja auditado', async () => {
    const before = (await AdminLogic.plans()).find(p => p.code === 'emprende')!
    const updated = await AdminLogic.updatePlan(1, 'emprende', { ...before, priceClp: 7990 })
    expect(updated.find(p => p.code === 'emprende')?.priceClp).toBe(7990)
    expect(await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'admin.plan_actualizado'")).toEqual({ n: 1 })
  })

  it('un usuario sin rol admin no entra al panel', async () => {
    const user = await createTestUser('curioso')
    const row = await queryOne<{ public_id: string }>('SELECT public_id FROM users WHERE id = ?', [user.id])
    const userToken = await signAccessToken({ id: user.id, publicId: row!.public_id, role: 'user' })
    expect((await metricsHandler(event(`ce_at=${userToken}`))).statusCode).toBe(403)
    const adminToken = await signAccessToken({ id: user.id, publicId: row!.public_id, role: 'admin' })
    expect((await metricsHandler(event(`ce_at=${adminToken}`))).statusCode).toBe(200)
  })
})
