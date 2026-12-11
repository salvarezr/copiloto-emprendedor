import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { AppError, audit, conflict, withTransaction } from '@copiloto/backend-shared'
import { MemoryDL, type FactInput } from '../memory/MemoryDL'
import { clp, iso, optionalText, toNullableNumber, toNumber } from '../shared'
import { type BusinessField, BusinessDL, type BusinessRow } from './BusinessDL'

const list = (label: string, max: number) => z.array(z.string().trim().min(1).max(60, `${label}: máximo 60 caracteres cada uno.`)).max(max, `${label}: máximo ${max}.`)

export const onboardingSchema = z.discriminatedUnion('path', [
  z.object({
    path: z.literal('A'),
    name: optionalText(120),
    skills: list('Habilidades', 12).min(1, 'Cuéntanos al menos una cosa que sepas hacer.'),
    interests: list('Intereses', 12).default([]),
    resources: optionalText(500),
    weeklyHours: z.coerce.number().int().min(1, 'Indica cuántas horas a la semana.').max(80, 'Máximo 80 horas.'),
    budgetClp: clp('Presupuesto'),
    sellPreference: z.enum(['online', 'presencial', 'ambos']),
    comuna: optionalText(80),
    region: optionalText(80)
  }),
  z.object({
    path: z.literal('B'),
    businessName: z.string().trim().min(2, 'Ingresa el nombre de tu emprendimiento.').max(120),
    category: z.string().trim().min(2, 'Elige un rubro.').max(80),
    whatYouSell: z.string().trim().min(5, 'Cuéntanos qué vendes.').max(1000),
    channels: list('Canales', 10).default([]),
    targetCustomer: optionalText(500),
    comuna: optionalText(80),
    region: optionalText(80),
    monthlyUnits: z.coerce.number().int().min(0).max(1_000_000).optional().nullable(),
    hourlyRateClp: clp('Valor de tu hora', 1_000_000).optional().nullable()
  })
])

export type OnboardingInput = z.infer<typeof onboardingSchema>

export const businessUpdateSchema = z.object({
  name: z.string().trim().min(2, 'El nombre es muy corto.').max(120).optional(),
  stage: z.enum(['idea', 'activo']).optional(),
  category: optionalText(80),
  description: optionalText(1000),
  targetCustomer: optionalText(500),
  comuna: optionalText(80),
  region: optionalText(80),
  weeklyHours: z.coerce.number().int().min(0).max(80).nullable().optional(),
  budgetClp: clp('Presupuesto').nullable().optional(),
  hourlyRateClp: clp('Valor de tu hora', 1_000_000).nullable().optional(),
  targetMarginPct: z.coerce.number().min(0, 'El margen no puede ser negativo.').max(90, 'Máximo 90%.').optional(),
  premiumMarginPct: z.coerce.number().min(0).max(90, 'Máximo 90%.').optional(),
  monthlyUnitsEstimate: z.coerce.number().int().min(0).max(1_000_000).nullable().optional(),
  vatMode: z.enum(['sin_iva', 'con_iva']).optional(),
  roundPrices: z.boolean().optional()
}).partial()

export type BusinessUpdate = z.infer<typeof businessUpdateSchema>

export interface PublicBusiness {
  publicId: string
  name: string
  stage: 'idea' | 'activo'
  onboardingPath: 'A' | 'B'
  category: string | null
  description: string | null
  targetCustomer: string | null
  comuna: string | null
  region: string | null
  weeklyHours: number | null
  budgetClp: number | null
  hourlyRateClp: number | null
  targetMarginPct: number
  premiumMarginPct: number
  monthlyUnitsEstimate: number | null
  vatMode: 'sin_iva' | 'con_iva'
  roundPrices: boolean
  onboardingCompletedAt: string | null
}

export function toPublicBusiness (row: BusinessRow): PublicBusiness {
  return {
    publicId: row.public_id,
    name: row.name,
    stage: row.stage,
    onboardingPath: row.onboarding_path,
    category: row.category,
    description: row.description,
    targetCustomer: row.target_customer,
    comuna: row.comuna,
    region: row.region,
    weeklyHours: toNullableNumber(row.weekly_hours),
    budgetClp: toNullableNumber(row.budget_clp),
    hourlyRateClp: toNullableNumber(row.hourly_rate_clp),
    targetMarginPct: toNumber(row.target_margin_pct),
    premiumMarginPct: toNumber(row.premium_margin_pct),
    monthlyUnitsEstimate: toNullableNumber(row.monthly_units_estimate),
    vatMode: row.vat_mode,
    roundPrices: row.round_prices === 1,
    onboardingCompletedAt: iso(row.onboarding_completed_at)
  }
}

const formatClp = (value: number): string => `$${value.toLocaleString('es-CL')}`
const location = (comuna: string | null, region: string | null): string | null =>
  [comuna, region].filter(Boolean).join(', ') || null

function fact (topic: FactInput['topic'], key: string, label: string, value: string | null): FactInput | null {
  if (value === null || value.trim() === '') return null
  return { publicId: randomUUID(), topic, key, label, value, status: 'confirmado', source: 'onboarding' }
}

const SELL_PREFERENCE = { online: 'Prefiere vender por internet', presencial: 'Prefiere vender en persona', ambos: 'Vender por internet y en persona' }

/** Traduce las respuestas del onboarding a columnas del negocio + hechos confirmados de la memoria. */
function fromOnboarding (input: OnboardingInput): { columns: Record<string, unknown>, facts: FactInput[] } {
  if (input.path === 'A') {
    return {
      columns: {
        name: input.name ?? 'Mi emprendimiento',
        stage: 'idea',
        onboarding_path: 'A',
        comuna: input.comuna,
        region: input.region,
        weekly_hours: input.weeklyHours,
        budget_clp: input.budgetClp
      },
      facts: [
        fact('habilidad', 'habilidades', 'Sabe hacer', input.skills.join(', ')),
        fact('interes', 'intereses', 'Le interesa', input.interests.join(', ')),
        fact('recurso', 'recursos', 'Herramientas y recursos', input.resources),
        fact('recurso', 'tiempo_semanal', 'Tiempo disponible', `${input.weeklyHours} horas a la semana`),
        fact('recurso', 'presupuesto_inicial', 'Presupuesto para partir', formatClp(input.budgetClp)),
        fact('preferencia', 'preferencia_venta', 'Cómo prefiere vender', SELL_PREFERENCE[input.sellPreference]),
        fact('perfil', 'ubicacion', 'Ubicación', location(input.comuna, input.region))
      ].filter((f): f is FactInput => f !== null)
    }
  }
  return {
    columns: {
      name: input.businessName,
      stage: 'activo',
      onboarding_path: 'B',
      category: input.category,
      description: input.whatYouSell,
      target_customer: input.targetCustomer,
      comuna: input.comuna,
      region: input.region,
      monthly_units_estimate: input.monthlyUnits ?? null,
      hourly_rate_clp: input.hourlyRateClp ?? null
    },
    facts: [
      fact('perfil', 'rubro', 'Rubro', input.category),
      fact('producto', 'que_vende', 'Qué vende', input.whatYouSell),
      fact('preferencia', 'canales_venta', 'Dónde vende', input.channels.join(', ')),
      fact('cliente', 'cliente_objetivo', 'A quién le vende', input.targetCustomer),
      fact('perfil', 'ubicacion', 'Ubicación', location(input.comuna, input.region))
    ].filter((f): f is FactInput => f !== null)
  }
}

export const BusinessLogic = {
  async getCurrent (userId: number): Promise<BusinessRow | null> {
    return await BusinessDL.findCurrentByUser(userId)
  },

  /** Para todo lo que depende del negocio: el id sale SIEMPRE del usuario autenticado. */
  async requireCurrent (userId: number): Promise<BusinessRow> {
    const business = await BusinessDL.findCurrentByUser(userId)
    if (business === null) throw new AppError(404, 'sin_emprendimiento', 'Primero cuéntanos de tu emprendimiento.')
    return business
  },

  async completeOnboarding (userId: number, input: OnboardingInput, ip?: string): Promise<BusinessRow> {
    const { columns, facts } = fromOnboarding(input)
    const businessId = await withTransaction(async (conn) => {
      if (await BusinessDL.findCurrentByUser(userId, conn) !== null) throw conflict('Ya completaste la configuración inicial.')
      const id = await BusinessDL.create({ ...columns, public_id: randomUUID(), user_id: userId, onboarding_completed_at: new Date() }, conn)
      for (const f of facts) await MemoryDL.upsert(id, f, conn)
      return id
    })
    await audit({ userId, actor: 'usuario', action: 'negocio.onboarding', entity: 'business', entityId: String(businessId), meta: { path: input.path }, ip })
    return await BusinessLogic.requireCurrent(userId)
  },

  async update (userId: number, changes: BusinessUpdate): Promise<BusinessRow> {
    const business = await BusinessLogic.requireCurrent(userId)
    await BusinessDL.update(business.id, changes as Partial<Record<BusinessField, unknown>>)
    return await BusinessLogic.requireCurrent(userId)
  }
}
