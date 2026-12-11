type Level = 'debug' | 'info' | 'warn' | 'error'

function serializeError (err: unknown): unknown {
  if (err instanceof Error) return { name: err.name, message: err.message, stack: err.stack }
  return err
}

function write (level: Level, msg: string, meta?: Record<string, unknown>): void {
  if (process.env.STAGE === 'test' && level !== 'error') return
  const payload: Record<string, unknown> = { level, msg, time: new Date().toISOString() }
  if (meta !== undefined) {
    for (const [key, value] of Object.entries(meta)) payload[key] = key === 'err' ? serializeError(value) : value
  }
  const line = JSON.stringify(payload)
  if (level === 'error') console.error(line)
  else console.log(line)
}

export const logger = {
  debug: (msg: string, meta?: Record<string, unknown>) => write('debug', msg, meta),
  info: (msg: string, meta?: Record<string, unknown>) => write('info', msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) => write('warn', msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => write('error', msg, meta)
}
