import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

export interface StorageProvider {
  put: (key: string, data: Buffer) => Promise<void>
  get: (key: string) => Promise<Buffer | null>
  remove: (key: string) => Promise<void>
}

/** Disco local (desarrollo). En AWS se reemplaza por S3 (Fase 7) con la misma interfaz. */
class LocalStorageProvider implements StorageProvider {
  constructor (private readonly root: string) {}

  private resolve (key: string): string {
    const full = path.resolve(this.root, key)
    if (!full.startsWith(path.resolve(this.root) + path.sep)) throw new Error('Clave de almacenamiento inválida')
    return full
  }

  async put (key: string, data: Buffer): Promise<void> {
    const file = this.resolve(key)
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, data)
  }

  async get (key: string): Promise<Buffer | null> {
    try {
      return await readFile(this.resolve(key))
    } catch {
      return null
    }
  }

  async remove (key: string): Promise<void> {
    await rm(this.resolve(key), { force: true })
  }
}

let provider: StorageProvider | null = null

export function getStorage (): StorageProvider {
  if (provider === null) {
    const mode = process.env.STORAGE_PROVIDER ?? 'local'
    if (mode !== 'local') throw new Error(`STORAGE_PROVIDER "${mode}" no está implementado todavía`)
    provider = new LocalStorageProvider(process.env.STORAGE_DIR ?? path.resolve(process.cwd(), '.storage'))
  }
  return provider
}

const SIGNATURES: Array<{ mime: string, check: (b: Buffer) => boolean }> = [
  { mime: 'image/jpeg', check: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', check: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/webp', check: b => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP' }
]

/** Tipo real según los primeros bytes (no confía en lo que diga el cliente). */
export function detectImageMime (data: Buffer): string | null {
  return SIGNATURES.find(s => s.check(data))?.mime ?? null
}
