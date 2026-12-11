// npm run db:migrate            → aplica migraciones pendientes en copiloto_dev
// npm run db:migrate -- --test  → en copiloto_test
// npm run db:reset              → borra todo (solo *_dev / *_test), migra y siembra
import { loadEnv } from './loadEnv'

loadEnv()

async function main (): Promise<void> {
  const { runMigrations } = await import('./lib')
  await runMigrations({ reset: process.argv.includes('--reset') })
}

main().catch((err) => {
  console.error(`✗ ${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
})
