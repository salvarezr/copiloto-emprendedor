import { existsSync } from 'node:fs'
import path from 'node:path'

/** Carga .env.local de la raíz. Con --test apunta a la BD de tests. */
export function loadEnv (): void {
  const file = path.resolve(__dirname, '../../.env.local')
  if (existsSync(file)) process.loadEnvFile(file)
  if (process.argv.includes('--test')) process.env.DB_NAME = process.env.DB_NAME_TEST ?? 'copiloto_test'
}
