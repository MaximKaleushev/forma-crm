import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:net'
async function freePort() {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  server.close()
  return port
}
test('Права доступа, история, комментарии, вложения и уведомления', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'forma-'))
  const port = await freePort()
  const pass = randomBytes(16).toString('hex')
  const server = spawn(process.execPath, [fileURLToPath(new URL('./index.js', import.meta.url))], {
    cwd,
    env: {
      ...process.env,
      DATABASE_URL: '',
      NODE_ENV: 'test',
      ADMIN_EMAIL: 'admin@example.org',
      ADMIN_PASSWORD: pass,
      PORT: String(port),
      LOCAL_PG_PORT: String(await freePort()),
    },
  })
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      server.kill('SIGTERM')
      await once(server, 'exit')
    }
    await rm(cwd, { recursive: true, force: true })
  })
  server.stderr.on('data', (data) => process.stderr.write(data))
  await new Promise((ok, fail) => {
    server.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('Forma listening')) ok()
    })
    server.once('exit', () => fail(Error('Server failed to start')))
  })
  function session() {
    let cookie = ''
    return async (path, body, expected = 200) => {
      const file = body instanceof FormData
      const resp = await fetch('http://127.0.0.1:' + port + '/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: { cookie, 'X-Forma': '1', ...(file ? {} : { 'content-type': 'application/json' }) },
        body: file ? body : JSON.stringify(body),
      })
      assert.equal(resp.status, expected, path)
      if (resp.headers.has('set-cookie')) cookie = resp.headers.get('set-cookie').split(';')[0]
      return resp.headers.get('content-type').includes('json') ? resp.json() : resp.text()
    }
  }
  const admin = session(),
    manager = session(),
    reader = session()
  assert.equal((await admin('data')).me, 0)
  await admin('events', undefined, 401)
  await admin('login', { email: 'admin@example.org', password: pass })
  const add = async (email, role, session) => {
    const data = await admin('users', { name: 'Ирина', email, role, phone: '', password: pass })
    await session('login', { email, password: pass })
    return data.id
  }
  const uid = await add('operator@example.org', 'Менеджер', manager)
  await add('reader@example.org', 'Наблюдатель', reader)
  await reader('tickets', {}, 403)
  await manager('users', {}, 403)
  const { id: client } = await manager('clients', {
    name: 'Компания',
    contact: 'Ирина',
    phone: '',
    email: 'client@example.org',
    notes: '',
    segment: 'VIP',
  })
  const { id } = await manager('tickets', {
    title: 'Счёт',
    client,
    assignee: uid,
    status: 'Новое',
    priority: 'Средний',
    description: '',
  })
  const path = 'tickets/' + id
  await manager(path, { status: 'Неизвестный' }, 400)
  await manager(path, { assignee: 9999, status: 'В работе' }, 400)
  assert.equal((await admin(path)).status, 'Новое')
  await manager(path, { status: 'В работе', priority: 'Высокий' })
  await manager(path + '/comment', { body: 'Проверяем' })
  const file = new FormData()
  file.set('file', new Blob(['Пример']), 'тест.txt')
  const upload = await manager(path + '/attachment', file)
  assert.equal(await reader('attachments/' + upload.id), 'Пример')
  const detail = await reader(path)
  assert.deepEqual(
    detail.events.map((e) => e.kind),
    ['created', 'status', 'priority', 'comment', 'file'],
  )
  assert.equal(detail.events.at(-1).body, 'тест.txt')
  assert.equal(detail.status, 'В работе')
  assert.equal((await admin('events')).length, 5)
  await admin('reads', {})
  assert.ok((await admin('events')).every((e) => e.read))
  assert.ok((await reader('events')).every((e) => !e.read))
  await admin('logout', {})
  assert.equal((await admin('data')).me, 0)
  await admin('events', undefined, 401)
})
