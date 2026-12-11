import { loadEnv } from './loadEnv'

loadEnv()

async function main (): Promise<void> {
  const { runSeed } = await import('./lib')
  const { closePool } = await import('@copiloto/backend-shared')
  try {
    await runSeed()
  } finally {
    await closePool()
  }
}

main().catch((err) => {
  console.error(`✗ ${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
})
