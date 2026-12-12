import 'dotenv/config'
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import pg from 'pg'
import { seed } from './seed.js'
export const demo = process.argv.includes('--demo')
export const digest = (value) => createHash('sha256').update(value).digest('hex')
export async function hash(password, salt = randomBytes(16).toString('hex')) {
  const key = await promisify(scrypt)(password, salt, 64)
  return salt + ':' + key.toString('hex')
}
export async function matches(password, stored) {
  const computed = await hash(password, stored?.split(':')[0])
  return !!stored && timingSafeEqual(Buffer.from(stored), Buffer.from(computed))
}
let embedded
async function local() {
  const { default: Postgres } = await import('embedded-postgres')
  const dir = resolve('.data', demo ? 'demo' : 'app')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const key = dir + '/password'
  if (!existsSync(key)) writeFileSync(key, randomBytes(32).toString('hex'), { mode: 0o600 })
  const opts = {
    password: readFileSync(key, 'utf8'),
    port: Number(process.env.LOCAL_PG_PORT || (demo ? 55432 : 55433)),
    user: 'postgres',
  }
  embedded = new Postgres({
    ...opts,
    authMethod: 'scram-sha-256',
    databaseDir: dir + '/pg',
    persistent: true,
    autoRehydrateSymlinks: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    postgresFlags: ['-h', '127.0.0.1', '-k', dir],
    onLog: console.log,
  })
  if (!existsSync(dir + '/pg/PG_VERSION')) await embedded.initialise()
  await embedded.start()
  return { ...opts, database: 'postgres', host: '127.0.0.1' }
}
if (demo && process.env.NODE_ENV === 'production') throw Error('Отключите деморежим в рабочем окружении')
if (demo && process.env.DATABASE_URL)
  throw Error('Для демо отключите DATABASE_URL. Демо использует отдельную локальную БД.')
if (!demo && !process.env.DATABASE_URL && process.env.NODE_ENV === 'production')
  throw Error('Задайте DATABASE_URL')
export const pool = new pg.Pool(
  process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : await local(),
)
pool.on('error', (err) => {
  if (err.code !== '57P01') console.error('PostgreSQL', err.message)
})
export async function transaction(fn) {
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const value = await fn(db)
    await db.query('COMMIT')
    return value
  } catch (e) {
    await db.query('ROLLBACK')
    throw e
  } finally {
    db.release()
  }
}
export async function init() {
  await transaction(async (db) => {
    await db.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
    if ((await db.query('SELECT 1 FROM users LIMIT 1')).rowCount) return
    if (demo) return seed(db)
    const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env
    if (!ADMIN_EMAIL?.includes('@') || !(ADMIN_PASSWORD?.length >= 10))
      throw Error(
        'Для первого запуска задайте ADMIN_EMAIL и ADMIN_PASSWORD (минимум 10 символов) в .env',
      )
    await db.query(
      "INSERT INTO users(name,email,password,role) VALUES ('Администратор',$1,$2,'Администратор')",
      [ADMIN_EMAIL.trim().toLowerCase(), await hash(ADMIN_PASSWORD)],
    )
  })
}
export async function close() {
  await pool.end()
  await embedded?.stop()
}
