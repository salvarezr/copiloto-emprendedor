import { createHash, randomUUID } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import mysql, { type RowDataPacket } from 'mysql2/promise'
import { env, execute, hashPassword, queryOne } from '@copiloto/backend-shared'

const MIGRATIONS_DIR = path.resolve(__dirname, '../migrations')

type Log = (message: string) => void

export async function runMigrations ({ reset = false, log = console.log }: { reset?: boolean, log?: Log } = {}): Promise<void> {
  const config = env.db
  if (reset && !/_(dev|test)$/.test(config.database)) {
    throw new Error(`Reset bloqueado: solo se permite en bases *_dev o *_test (actual: ${config.database})`)
  }

  const conn = await mysql.createConnection({ ...config, multipleStatements: true, timezone: 'Z' })
  try {
    await conn.query("SET time_zone = '+00:00'")

    if (reset) {
      const [tables] = await conn.query<RowDataPacket[]>(
        'SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [config.database]
      )
      await conn.query('SET FOREIGN_KEY_CHECKS = 0')
      for (const row of tables) await conn.query(`DROP TABLE IF EXISTS \`${String(row.t)}\``)
      await conn.query('SET FOREIGN_KEY_CHECKS = 1')
      log(`↺ ${config.database}: ${tables.length} tablas eliminadas`)
    }

    await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name VARCHAR(190) PRIMARY KEY,
      checksum CHAR(64) NOT NULL,
      applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    )`)

    const [appliedRows] = await conn.query<RowDataPacket[]>('SELECT name, checksum FROM schema_migrations')
    const applied = new Map(appliedRows.map(row => [String(row.name), String(row.checksum)]))
    const files = (await readdir(MIGRATIONS_DIR)).filter(file => /^\d{4}_.+\.sql$/.test(file)).sort()

    let count = 0
    for (const file of files) {
      const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8')
      const checksum = createHash('sha256').update(sql).digest('hex')
      const previous = applied.get(file)
      if (previous !== undefined) {
        if (previous !== checksum) {
          throw new Error(`La migración ${file} cambió después de aplicarse. Crea una migración nueva en vez de editarla.`)
        }
        continue
      }
      log(`→ aplicando ${file}`)
      await conn.query(sql)
      await conn.query('INSERT INTO schema_migrations (name, checksum) VALUES (?, ?)', [file, checksum])
      count++
    }
    log(count === 0 ? `✓ ${config.database} al día` : `✓ ${config.database}: ${count} migración(es) aplicada(s)`)
  } finally {
    await conn.end()
  }
}

const PLANS = [
  {
    code: 'gratis',
    name: 'Gratis',
    description: 'Para dar los primeros pasos y conocer tu copiloto.',
    price: 0,
    features: ['descubrimiento_basico', 'calculadora_basica', 'copiloto_limitado'],
    bullets: ['Descubrimiento de ideas básico', 'Hasta 3 productos', 'Calculadora de costos y precios', 'Consultas limitadas al copiloto'],
    limits: { max_products: 3, ai_credits_month: 30, research_month: 0, max_businesses: 1 },
    highlighted: false
  },
  {
    code: 'emprende',
    name: 'Emprende',
    description: 'Ordena tu catálogo y cobra lo que corresponde.',
    price: 6990,
    features: ['catalogo', 'costos_precios', 'copiloto', 'asistente_comercial'],
    bullets: ['Catálogo de productos', 'Costos y precios con margen', 'Copiloto para tu negocio', 'Asistente comercial (Instagram, WhatsApp y más)'],
    limits: { max_products: 30, ai_credits_month: 300, research_month: 0, max_businesses: 1 },
    highlighted: false
  },
  {
    code: 'crece',
    name: 'Crece',
    description: 'Compárate con el mercado y toma mejores decisiones.',
    price: 10990,
    features: ['catalogo', 'costos_precios', 'copiloto', 'asistente_comercial', 'investigacion_mercado', 'competencia', 'analisis_negocio', 'recomendaciones_avanzadas'],
    bullets: ['Todo lo de Emprende', 'Investigación de precios de mercado', 'Comparación con la competencia', 'Análisis y recomendaciones avanzadas'],
    limits: { max_products: 100, ai_credits_month: 800, research_month: 20, max_businesses: 1 },
    highlighted: true
  },
  {
    code: 'pro',
    name: 'Pro',
    description: 'Más capacidad para negocios que ya están creciendo.',
    price: 19990,
    features: ['catalogo', 'costos_precios', 'copiloto', 'asistente_comercial', 'investigacion_mercado', 'competencia', 'analisis_negocio', 'recomendaciones_avanzadas', 'varios_catalogos', 'analisis_avanzado'],
    bullets: ['Todo lo de Crece', 'Límites ampliados', 'Mayor capacidad del copiloto', 'Varios catálogos', 'Análisis avanzado'],
    limits: { max_products: 500, ai_credits_month: 2000, research_month: 60, max_businesses: 3 },
    highlighted: false
  }
]

async function ensureUser (email: string | undefined, password: string | undefined, name: string, role: 'user' | 'admin', log: Log): Promise<void> {
  if (email === undefined || email === '' || password === undefined || password === '') return
  const normalized = email.trim().toLowerCase()
  const existing = await queryOne<{ id: number }>('SELECT id FROM users WHERE email = ?', [normalized])
  if (existing !== null) return
  await execute(
    'INSERT INTO users (public_id, email, password_hash, name, role, email_verified_at) VALUES (?, ?, ?, ?, ?, NOW(3))',
    [randomUUID(), normalized, await hashPassword(password), name, role]
  )
  log(`+ usuario ${role}: ${normalized}`)
}

/** Idempotente: solo crea lo que falta (no pisa planes editados desde el admin). */
export async function runSeed ({ log = console.log }: { log?: Log } = {}): Promise<void> {
  for (const [index, plan] of PLANS.entries()) {
    const result = await execute(
      `INSERT IGNORE INTO plans (code, name, description, price_clp, features, bullets, limits, highlighted, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [plan.code, plan.name, plan.description, plan.price, JSON.stringify(plan.features), JSON.stringify(plan.bullets),
        JSON.stringify(plan.limits), plan.highlighted ? 1 : 0, index]
    )
    if (result.affectedRows > 0) log(`+ plan ${plan.code}`)
  }
  await ensureUser(process.env.SEED_ADMIN_EMAIL, process.env.SEED_ADMIN_PASSWORD, 'Administración', 'admin', log)
  await ensureUser(process.env.SEED_DEMO_EMAIL, process.env.SEED_DEMO_PASSWORD, 'Catherine', 'user', log)
  log('✓ seed listo')
}
