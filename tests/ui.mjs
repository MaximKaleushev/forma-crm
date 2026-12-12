import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile, mkdtemp, rm, symlink } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import { createServer } from 'node:net'
async function freePort() {
  const server = createServer().listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  server.close()
  return port
}
test('Основные сценарии CRM в Chromium', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'forma-e2e-'))
  const port = await freePort()
  const pass = randomBytes(16).toString('hex')
  await symlink(resolve('dist'), join(cwd, 'dist'), 'junction')
  const server = spawn(process.execPath, [resolve('server/index.js'), '--demo'], {
    cwd,
    env: {
      ...process.env,
      DATABASE_URL: '',
      NODE_ENV: 'test',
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
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' })
  t.after(() => b.close())
  const p = await b.newPage({ locale: 'ru-RU' })
  p.setDefaultTimeout(10000)
  p.on('pageerror', console.error)
  const go = (path) => p.goto('http://127.0.0.1:' + port + path, { waitUntil: 'networkidle' })
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const fill = (name, v) => p.locator('[name="' + name + '"]').fill(v)
  const clicktext = (text) => p.getByText(text, { exact: true }).first().click()
  await go('/')
  await btn('Последние 14 дней').click()
  await btn('Последние 7 дней').click()
  await clicktext('Всего обращений')
  await p.waitForURL(/tickets\?from/)
  await btn('Вперёд').click()
  await p.locator('.pagination').getByText(/16–30/).waitFor()
  console.log('dashboard OK')
  await go('/clients')
  await btn('Добавить клиента').click()
  const name = 'Вишня ' + Date.now()
  await fill('name', name)
  await fill('contact', 'Светлана Орлова')
  await fill('email', 'new@example.org')
  await btn('Сохранить').click()
  await p.getByRole('heading', { name }).waitFor()
  await btn('Создать обращение').click()
  await fill('title', name)
  await fill('description', 'Просьба уточнить настройки.')
  await p.locator('dialog').getByText('Создать обращение', { exact: true }).click()
  await p.waitForURL(/tickets\/[0-9]+/)
  await p.locator('[aria-label="Статус"]').selectOption({ label: 'Решено' })
  await p.getByText(/Статус изменён/).waitFor()
  await p.getByPlaceholder('Добавить комментарий…').fill('Отправили ответ клиенту.')
  await btn('Отправить').click()
  await p.getByText('Отправили ответ клиенту.').waitFor()
  await p
    .locator('input[type=file]')
    .setInputFiles({ name: 'Данные.txt', mimeType: 'text/plain', buffer: Buffer.from('Пример') })
  await p.getByText('Данные.txt').waitFor()

  await p.reload({ waitUntil: 'networkidle' })
  await btn('Вложения').click()
  await p.getByText('Данные.txt').waitFor()
  console.log('client & ticket OK')
  await go('/reports')
  await p.getByPlaceholder('Номер, тема или клиент').fill(name)
  await p.getByText('Отчёт по обращениям · 1', { exact: false }).first().waitFor()
  const [download] = await Promise.all([p.waitForEvent('download'), btn('Экспорт CSV').click()])
  const csv = await readFile(await download.path(), 'utf8')
  assert.ok(csv.includes(name) && csv.includes('Решено') && csv.split('\n').length === 2)
  console.log('csv OK')
  await go('/notifications')
  await btn('Прочитать все').click()
  await btn('Непрочитанные').click()
  await p.getByText('Нет новых событий').waitFor()
  await p.keyboard.press('Control+k')
  await p.getByPlaceholder('Найти обращение или клиента').fill(name)
  await p.locator('dialog a').first().click()
  await p.waitForURL(/tickets\/[0-9]+/)
  console.log('notifications and search OK')
  await go('/users')
  await btn('Добавить пользователя').click()
  await fill('name', 'Тест Чтения')
  const email = 'test' + Date.now() + '@example.org'
  await fill('email', email)
  await fill('password', pass)
  await p.locator('select[name=role]').selectOption({ label: 'Наблюдатель' })
  await btn('Сохранить').click()
  await p.getByText(email).waitFor()
  await p.locator('header .account button').first().click()
  await btn('Выйти').click()
  await p.getByText('Вход в систему').waitFor()
  await fill('email', email)
  await fill('password', pass)
  await btn('Войти').click()
  await p.locator('.accountText').getByText('Наблюдатель').waitFor()
  assert.equal(await btn('Создать обращение').count(), 0)
  console.log('role and login OK')
  await p.setViewportSize({ width: 375, height: 815 })
  for (const path of [
    '/clients',
    '/tickets',
    '/reports',
    '/users',
    '/notifications',
    '/tickets/4439',
    '/clients/1',
    '/',
  ]) {
    await go(path)
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    console.log(path, 'overflow', overflow)
    assert.equal(overflow, 0, path)
  }
})
