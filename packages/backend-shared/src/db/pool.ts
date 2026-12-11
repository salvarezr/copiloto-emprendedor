import mysql, { type Pool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise'
import { env } from '../config/env'

let pool: Pool | null = null

export type Executor = Pool | PoolConnection

export function getPool (): Pool {
  if (pool === null) {
    pool = mysql.createPool({
      ...env.db,
      // Lambda: pocas conexiones por contenedor. En AWS va detrás de RDS Proxy.
      connectionLimit: Number(process.env.DB_POOL_SIZE ?? 3),
      timezone: 'Z',
      decimalNumbers: true,
      charset: 'utf8mb4'
    })
    // Todo en UTC: NOW(3) y CURRENT_TIMESTAMP(3) quedan consistentes con las fechas de JS.
    pool.pool.on('connection', (conn) => {
      conn.query("SET time_zone = '+00:00'")
    })
  }
  return pool
}

export async function closePool (): Promise<void> {
  if (pool !== null) {
    const current = pool
    pool = null
    await current.end()
  }
}

/** SELECT: devuelve filas tipadas. Siempre con parámetros `?`, nunca concatenar valores. */
export async function query<T> (sql: string, params: unknown[] = [], conn: Executor = getPool()): Promise<T[]> {
  const [rows] = await conn.query<RowDataPacket[]>(sql, params)
  return rows as unknown as T[]
}

export async function queryOne<T> (sql: string, params: unknown[] = [], conn: Executor = getPool()): Promise<T | null> {
  const rows = await query<T>(sql, params, conn)
  return rows[0] ?? null
}

/** INSERT / UPDATE / DELETE. */
export async function execute (sql: string, params: unknown[] = [], conn: Executor = getPool()): Promise<ResultSetHeader> {
  const [result] = await conn.query<ResultSetHeader>(sql, params)
  return result
}

export async function withTransaction<T> (fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await getPool().getConnection()
  try {
    await conn.beginTransaction()
    const result = await fn(conn)
    await conn.commit()
    return result
  } catch (err) {
    await conn.rollback()
    throw err
  } finally {
    conn.release()
  }
}
