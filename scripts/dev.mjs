#!/usr/bin/env node
// Levanta todo el entorno local: web (Vite) + servicios (serverless-offline).
// Uso:  npm run dev                 → todo
//       npm run dev -- web core     → solo los indicados (ahorra RAM)
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')

const [major] = process.versions.node.split('.').map(Number)
if (major < 22) {
  console.error(`Este proyecto necesita Node 22 (tienes ${process.version}). Ejecuta "nvm use" en la raíz del proyecto.`)
  process.exit(1)
}

const envFile = path.join(root, '.env.local')
if (!existsSync(envFile)) {
  console.error('Falta .env.local. Copia .env.example a .env.local y completa los valores.')
  process.exit(1)
}
process.loadEnvFile(envFile)

const sls = path.join(root, 'node_modules/.bin/serverless')
const all = [
  { name: 'web', color: 35, cmd: 'npm', args: ['run', 'dev', '-w', '@copiloto/web'], cwd: root },
  { name: 'core', color: 36, cmd: sls, args: ['offline', 'start', '--stage', 'local'], cwd: path.join(root, 'services/api-core') },
  { name: 'copilot', color: 33, cmd: sls, args: ['offline', 'start', '--stage', 'local'], cwd: path.join(root, 'services/api-copilot') },
  { name: 'billing', color: 32, cmd: sls, args: ['offline', 'start', '--stage', 'local'], cwd: path.join(root, 'services/api-billing') }
]

const wanted = process.argv.slice(2)
const selected = wanted.length > 0 ? all.filter(p => wanted.includes(p.name)) : all
if (selected.length === 0) {
  console.error(`Nombres válidos: ${all.map(p => p.name).join(', ')}`)
  process.exit(1)
}

const env = {
  ...process.env,
  // Fotos y archivos locales en la raíz del proyecto (ignorada por git).
  STORAGE_DIR: process.env.STORAGE_DIR ?? path.join(root, '.storage'),
  SLS_TELEMETRY_DISABLED: '1',
  SLS_NOTIFICATIONS_MODE: 'off',
  FORCE_COLOR: '1'
}

const children = selected.map(p => {
  const child = spawn(p.cmd, p.args, { cwd: p.cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
  const prefix = `\x1b[${p.color}m[${p.name}]\x1b[0m `
  const pipe = (stream, out) => {
    let buffer = ''
    stream.on('data', chunk => {
      buffer += chunk
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) out.write(prefix + line + '\n')
    })
  }
  pipe(child.stdout, process.stdout)
  pipe(child.stderr, process.stderr)
  child.on('exit', code => process.stdout.write(`${prefix}terminó (código ${code ?? 'señal'})\n`))
  return child
})

let stopping = false
const stop = () => {
  if (stopping) return
  stopping = true
  for (const child of children) if (child.exitCode === null) child.kill('SIGINT')
  setTimeout(() => process.exit(0), 1500)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
