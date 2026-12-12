import express from 'express'
import cookieParser from 'cookie-parser'
import compression from 'compression'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import multer from 'multer'
import { z } from 'zod'
import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'
import { demo, pool, transaction, init, close, digest, matches, hash } from './db.js'

const app = express(),
  api = express.Router()
const admin = 'Администратор',
  viewer = 'Наблюдатель'
const profile = 'id,name,email,role,photo,phone'
const text = z.string().trim().min(1).max(150)
const email = z.email().toLowerCase().max(254)
const password = z.string().min(10).max(128)
const user = z.object({
  name: text,
  email,
  phone: z.string().max(40),
  role: z.enum([admin, 'Менеджер', viewer]),
  password: password.optional(),
})
const client = z.object({
  name: text,
  contact: text,
  email,
  phone: z.string().max(40),
  segment: z.enum(['VIP', 'Малый бизнес', 'Средний бизнес', 'Корпоративный']),
  notes: z.string().max(5000),
})
const id = z.number().int().positive().max(2147483647)
const ticket = z.object({
  title: text,
  description: z.string().max(8000),
  client: id,
  assignee: id.nullable(),
  status: z.enum(['Новое', 'В работе', 'Ожидает', 'Решено']),
  priority: z.enum(['Высокий', 'Средний', 'Низкий']),
})
function check(ok, status = 403, message = 'Недостаточно прав') {
  if (!ok) throw Object.assign(new Error(message), { status })
}
const param = (req) => z.coerce.number().pipe(id).parse(req.params.id)
const find = (row) => {
  check(row, 404, 'Запись не найдена')
  return row
}
const single = async (sql, args = [], db = pool) => (await db.query(sql, args)).rows[0]
// Enable embedding only for the isolated demo behind the ChatGPT HTTPS preview.
const preview = demo && process.argv.includes('--chatgpt-preview')
const frameAncestors = [
  "'self'",
  'https://chatgpt.com',
  'https://*.chatgpt.com',
  'https://*.chatgpt.site',
  'app:',
  'codex:',
]
app.use(
  helmet({
    ...(preview && { xFrameOptions: false }),
    contentSecurityPolicy: {
      directives: {
        'upgrade-insecure-requests': null,
        ...(preview && { 'frame-ancestors': frameAncestors }),
      },
    },
  }),
  compression(),
  cookieParser(),
  express.json({ limit: '80kb' }),
)
app.use('/api', api)
api.use((req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (req.method !== 'GET') check(req.get('X-Forma') === '1')
  next()
})
const cookie = {
  httpOnly: true,
  sameSite: preview ? 'none' : 'lax',
  secure: preview || process.env.NODE_ENV === 'production',
  partitioned: preview,
}
api.post(
  '/login',
  rateLimit({ windowMs: 60000, limit: 30, message: { error: 'Повторите через минуту' } }),
  async (req, res) => {
    const account =
      demo && req.body.demo
        ? await single('SELECT id FROM users WHERE id=1')
        : await single('SELECT id,password FROM users WHERE email=$1', [email.parse(req.body.email)])
    if (!(demo && req.body.demo))
      check(
        await matches(z.string().max(128).parse(req.body.password), account?.password),
        401,
        'Неверная почта или пароль',
      )
    const token = randomBytes(32).toString('hex')
    await pool.query("INSERT INTO sessions VALUES($1,$2,now()+interval '7 days')", [
      digest(token),
      account.id,
    ])
    res.cookie('forma', token, { ...cookie, maxAge: 7 * 86400000 }).json({ ok: true })
  },
)
api.post('/logout', async (req, res) => {
  await pool.query('DELETE FROM sessions WHERE token=$1', [digest(req.cookies.forma || '')])
  res.clearCookie('forma', cookie).cookie('signedOut', '1', cookie).json({ ok: true })
})
api.use(async (req, res, next) => {
  req.me = await single(
    'SELECT id,role FROM users JOIN sessions ON user_id=id WHERE token=$1 AND expires>now()',
    [digest(req.cookies.forma || '')],
  )
  if (!req.me && req.path === '/data' && req.method === 'GET')
    return res.json({ me: 0, demo, auto: demo && !req.cookies.signedOut })
  if (!req.me) return res.status(401).json({ demo, error: 'Войдите в систему' })
  if (req.method !== 'GET' && !req.path.startsWith('/reads') && req.path !== '/profile')
    check(req.me.role !== viewer)
  next()
})
api.get('/data', async (req, res) => {
  const [clients, users, tickets] = await Promise.all(
    [
      'SELECT * FROM clients ORDER BY id DESC',
      'SELECT ' + profile + ' FROM users ORDER BY id',
      'SELECT id,title,client,assignee,status,priority,created FROM tickets ORDER BY id DESC',
    ].map(async (sql) => (await pool.query(sql)).rows),
  )
  res.json({ clients, users, tickets, me: req.me.id, demo })
})
api.get('/events', async (req, res) => {
  const rows = (
    await pool.query(
      `SELECT e.*,r.reader IS NOT NULL AS read FROM events e LEFT JOIN reads r ON r.event=e.id AND reader=$1 ORDER BY e.created DESC,e.id DESC LIMIT 100`,
      [req.me.id],
    )
  ).rows
  res.json(rows)
})
api.post('/reads', async (req, res) => {
  const event = id.nullish().parse(req.body.event)
  await pool.query(
    'INSERT INTO reads SELECT $1,id FROM events WHERE $2::int IS NULL OR id=$2 ON CONFLICT DO NOTHING',
    [req.me.id, event],
  )
  res.json({ ok: true })
})
api.post('/profile', async (req, res) => {
  const p = user.pick({ name: true, email: true, phone: true, password: true }).parse(req.body)
  await transaction(async (db) => {
    if (p.password) {
      const current = await single('SELECT password FROM users WHERE id=$1 FOR UPDATE', [req.me.id], db)
      check(
        await matches(
          z
            .string()
            .max(128)
            .parse(req.body.current || ''),
          current.password,
        ),
        400,
        'Неверный текущий пароль',
      )
      await db.query('UPDATE users SET password=$1 WHERE id=$2', [await hash(p.password), req.me.id])
      await db.query('DELETE FROM sessions WHERE user_id=$1 AND token<>$2', [
        req.me.id,
        digest(req.cookies.forma),
      ])
    }
    await db.query('UPDATE users SET name=$1,email=$2,phone=$3 WHERE id=$4', [
      p.name,
      p.email,
      p.phone,
      req.me.id,
    ])
  })
  res.json({ ok: true })
})
api.post(['/users', '/users/:id'], async (req, res) => {
  check(req.me.role === admin)
  const p = user.parse(req.body)
  const uid = req.params.id ? param(req) : null
  check(uid !== req.me.id, 400, 'Свой профиль можно изменить в настройках')
  const fields = [p.name, p.email, p.phone, p.role, p.password ? await hash(p.password) : null]
  if (!uid) {
    check(p.password, 400, 'Задайте пароль')
    return res.json(
      await single(
        'INSERT INTO users(name,email,phone,role,password) VALUES($1,$2,$3,$4,$5) RETURNING id',
        fields,
      ),
    )
  }
  await transaction(async (db) => {
    find(
      await single(
        'UPDATE users SET name=$1,email=$2,phone=$3,role=$4,password=coalesce($5,password) WHERE id=$6 RETURNING id',
        [...fields, uid],
        db,
      ),
    )
    if (p.password) await db.query('DELETE FROM sessions WHERE user_id=$1', [uid])
  })
  res.json({ id: uid })
})
api.post(['/clients', '/clients/:id'], async (req, res) => {
  const p = client.parse(req.body)
  const args = [p.name, p.contact, p.email, p.phone, p.segment, p.notes]
  res.json(
    find(
      req.params.id
        ? await single(
            'UPDATE clients SET name=$1,contact=$2,email=$3,phone=$4,segment=$5,notes=$6 WHERE id=$7 RETURNING id',
            [...args, param(req)],
          )
        : await single(
            'INSERT INTO clients(name,contact,email,phone,segment,notes) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
            args,
          ),
    ),
  )
})
api.get('/tickets/:id', async (req, res) => {
  const tid = param(req)
  const row = find(await single('SELECT * FROM tickets WHERE id=$1', [tid]))
  row.events = (await pool.query('SELECT * FROM events WHERE ticket=$1 ORDER BY created,id', [tid])).rows
  res.json(row)
})
const addEvent = (db, tid, actor, kind, body) =>
  single(
    'INSERT INTO events(ticket,actor,kind,body) VALUES($1,$2,$3,$4) RETURNING id',
    [tid, actor, kind, body],
    db,
  )
api.post('/tickets', async (req, res) => {
  const t = ticket.parse(req.body)
  res.json(
    await transaction(async (db) => {
      const row = await single(
        'INSERT INTO tickets (title,description,client,assignee,status,priority) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
        [t.title, t.description, t.client, t.assignee, t.status, t.priority],
        db,
      )
      await addEvent(db, row.id, req.me.id, 'created', 'Обращение создано')
      return row
    }),
  )
})
api.post('/tickets/:id', async (req, res) => {
  const patch = ticket.pick({ status: true, priority: true, assignee: true }).partial().parse(req.body)
  const tid = param(req)
  await transaction(async (db) => {
    const old = find(await single('SELECT * FROM tickets WHERE id=$1 FOR UPDATE', [tid], db))
    const next = { ...old, ...patch }
    await db.query('UPDATE tickets SET status=$1,priority=$2,assignee=$3 WHERE id=$4', [
      next.status,
      next.priority,
      next.assignee,
      tid,
    ])
    for (const key of Object.keys(patch)) {
      if (old[key] === next[key]) continue
      const label = { status: 'Статус', priority: 'Приоритет', assignee: 'Исполнитель' }[key]
      const value = async (val) =>
        key !== 'assignee'
          ? val
          : val
            ? (await single('SELECT name FROM users WHERE id=$1', [val], db)).name
            : 'Не назначен'
      await addEvent(
        db,
        tid,
        req.me.id,
        key,
        label + ' изменён с «' + (await value(old[key])) + '» на «' + (await value(next[key])) + '»',
      )
    }
  })
  res.json({ id: tid })
})
api.post('/tickets/:id/comment', async (req, res) => {
  const tid = param(req)
  res.json(
    await addEvent(
      pool,
      tid,
      req.me.id,
      'comment',
      z.string().trim().min(1).max(4000).parse(req.body.body),
    ),
  )
})
const upload = multer({ limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 1 } })
api.post('/tickets/:id/attachment', upload.single('file'), async (req, res) => {
  check(req.file, 400, 'Выберите файл')
  const name = Buffer.from(req.file.originalname, 'latin1')
    .toString('utf8')
    .replace(/[\x00-\x1f]/g, '')
    .slice(0, 200)
  res.json(
    await transaction(async (db) => {
      const event = await addEvent(db, param(req), req.me.id, 'file', name)
      await db.query('INSERT INTO attachments VALUES ($1,$2)', [event.id, req.file.buffer])
      return event
    }),
  )
})
api.get('/attachments/:id', async (req, res) => {
  const row = find(
    await single('SELECT body,content FROM attachments JOIN events ON event=id WHERE id=$1', [
      param(req),
    ]),
  )
  res.attachment(row.body).type('application/octet-stream').send(row.content)
})
api.use((req, res) => res.status(404).json({ error: 'Адрес не найден' }))
app.use(express.static('dist'))
app.get('/{*path}', (req, res) => res.sendFile(resolve('dist/index.html')))
app.use((err, req, res, next) => {
  if (err instanceof z.ZodError)
    return res.status(400).json({ error: 'Проверьте заполнение полей и формат данных' })
  if (err instanceof multer.MulterError)
    return res.status(400).json({ error: 'Загрузите один файл до 10 МБ' })
  if (err.code === '23505') return res.status(409).json({ error: 'Эта почта уже используется' })
  if (err.code === '23503') return res.status(400).json({ error: 'Связанная запись не найдена' })
  if (!err.status) console.error(err)
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Ошибка сервера' })
})
try {
  await init()
} catch (e) {
  await close()
  throw e
}
const port = Number(process.env.PORT || 3000)
const server = app.listen(port, '0.0.0.0', () => console.log('Forma listening on ' + port))
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () =>
    server.close(async () => {
      await close()
    }),
  )
