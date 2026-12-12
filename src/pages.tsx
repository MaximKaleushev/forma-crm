import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCheck,
  Download,
  FileText,
  Paperclip,
  Pencil,
  Plus,
  Send,
  X,
} from 'lucide-react'
import {
  api,
  contains,
  dateTime,
  errorText,
  fmt,
  keyDay,
  num,
  priorities,
  roles,
  segments,
  statuses,
  useApp,
  useEdit,
  useMe,
  type Activity,
  type Detail,
} from './store'
import { Avatar, Empty, InputSearch, NewTicket, Paging, Select, Status, TicketsTable, Title } from './ui'
function useFilters() {
  const [params, update] = useSearchParams()
  const get = (k: string) => params.get(k) || ''
  const set = (k: string) => (v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    update(next, { replace: true })
  }
  const inRange = (created: string) => {
    if (!get('from') && !get('to')) return true
    const day = keyDay(created)
    return (!get('from') || day >= get('from')) && (!get('to') || day <= get('to'))
  }
  const filter = (key: string, label: string, items: (string | string[])[]) => (
    <Select value={get(key)} options={[['', label], ...items]} label={label} change={set(key)} />
  )
  const dates = (
    <>
      <div className="dates">
        <input
          aria-label="Начало периода"
          type="date"
          value={get('from')}
          max={get('to') || undefined}
          onChange={(e) => set('from')(e.target.value)}
        />{' '}
        —{' '}
        <input
          aria-label="Конец периода"
          type="date"
          value={get('to')}
          min={get('from')}
          onChange={(e) => set('to')(e.target.value)}
        />
      </div>
    </>
  )
  const clear = params.size > 0 && (
    <button className="btn smallBtn" onClick={() => update({})}>
      <X size={14} />
      Сбросить
    </button>
  )
  return { params, get, set, inRange, filter, dates, clear }
}
export function Tickets({ report = false }: { report?: boolean }) {
  const { tickets, users, userById, clientById } = useApp()
  const { params, get, set, inRange, filter, dates, clear } = useFilters()
  const rows = useMemo(
    () =>
      tickets.filter(
        (t) =>
          (!get('status') || get('status') === t.status) &&
          (!get('priority') || get('priority') === t.priority) &&
          (!get('agent') || get('agent') === String(t.assignee || 0)) &&
          inRange(t.created) &&
          contains('#' + t.id + ' ' + t.title + ' ' + clientById[t.client]?.name, get('q')),
      ),
    [tickets, clientById, params],
  )
  function download() {
    const data = [
      ['Номер', 'Тема обращения', 'Клиент', 'Статус', 'Приоритет', 'Исполнитель', 'Создано'],
      ...rows.map((t) => [
        String(t.id),
        t.title,
        clientById[t.client]?.name,
        t.status,
        t.priority,
        userById[t.assignee || 0]?.name || 'Не назначен',
        fmt(t.created, 'yyyy-MM-dd HH:mm'),
      ]),
    ]
    const csv = data
      .map((row) =>
        row.map((v) => '"' + (/^[\s=+@-]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"').join(';'),
      )
      .join('\r\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
    link.download = 'Forma-' + keyDay(new Date()) + '.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  return (
    <>
      <Title
        actions={
          report ? (
            <button className="btn primary" disabled={!rows.length} onClick={download}>
              <Download size={17} />
              Экспорт CSV
            </button>
          ) : (
            <NewTicket />
          )
        }
      >
        {report ? 'Отчёты' : 'Обращения'}
      </Title>
      <section className="panel">
        <div className="filters">
          <InputSearch value={get('q')} change={set('q')} placeholder="Номер, тема или клиент" />
          {filter('status', 'Все статусы', statuses)}
          {filter('priority', 'Все приоритеты', priorities)}
          {filter('agent', 'Все исполнители', [
            ['0', 'Не назначен'],
            ...users.map((u) => [String(u.id), u.name]),
          ])}
          {dates}
          {clear}
        </div>
        <div className="counter">
          {report ? 'Отчёт по обращениям' : 'Найдено'} · {num(rows.length)}{' '}
          {report && <span>Решено · {num(rows.filter((r) => r.status === statuses[3]).length)}</span>}
        </div>
        <TicketsTable rows={rows} />
      </section>
    </>
  )
}
export function Clients() {
  const { clients, open } = useApp(),
    edit = useEdit(),
    go = useNavigate()
  const { params, get, set, inRange, filter, dates, clear } = useFilters()
  const rows = useMemo(
    () =>
      clients.filter(
        (c) =>
          (!get('segment') || c.segment === get('segment')) &&
          inRange(c.created) &&
          contains([c.name, c.email, c.phone, c.contact].join(' '), get('q')),
      ),
    [clients, params],
  )
  const [page, setPage] = useState(0)
  useEffect(() => setPage(0), [params])
  return (
    <>
      <Title
        actions={
          edit && (
            <button className="btn primary" onClick={() => open('client')}>
              <Plus size={18} />
              Добавить клиента
            </button>
          )
        }
      >
        Клиенты
      </Title>
      <section className="panel">
        <div className="filters">
          <InputSearch value={get('q')} change={set('q')} placeholder="Имя, компания, телефон, почта" />
          {filter('segment', 'Все сегменты', segments)}
          {dates}
          {clear}
        </div>
        <div className="counter">Найдено · {num(rows.length)}</div>
        {rows.length ? (
          <>
            <div className="overflow">
              <table>
                <thead>
                  <tr>
                    <th>Клиент</th>
                    <th>Сегмент</th>
                    <th>Контактное лицо</th>
                    <th>Телефон</th>
                    <th>Почта</th>
                    <th>Добавлен</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(page * 15, page * 15 + 15).map((c) => (
                    <tr key={c.id} onClick={() => go('/clients/' + c.id)}>
                      <td>
                        <Link to={'/clients/' + c.id}>{c.name}</Link>
                      </td>
                      <td>
                        <span className="tag">{c.segment}</span>
                      </td>
                      <td>{c.contact}</td>
                      <td>{c.phone || '—'}</td>
                      <td>{c.email}</td>
                      <td>{fmt(c.created)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Paging page={page} set={setPage} total={rows.length} />
          </>
        ) : (
          <Empty />
        )}
      </section>
    </>
  )
}
function Back({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="back">
      <ArrowLeft size={16} />
      {children}
    </Link>
  )
}
export function ClientPage() {
  const id = Number(useParams().id),
    edit = useEdit(),
    { clientById, tickets, open } = useApp()
  const c = clientById[id]
  const rows = useMemo(() => tickets.filter((t) => t.client === id), [tickets, id])
  if (!c) return <Empty>Клиент не найден</Empty>
  return (
    <>
      <Back to="/clients">Клиенты</Back>
      <Title
        actions={
          edit && (
            <>
              <button className="btn" onClick={() => open('client', id)}>
                <Pencil size={16} />
                Изменить
              </button>
              <NewTicket client={id} />
            </>
          )
        }
      >
        {c.name}
      </Title>
      <section className="panel pad info">
        {[
          ['Контактное лицо', c.contact],
          ['Сегмент', c.segment],
          ['Электронная почта', c.email],
          ['Телефон', c.phone || '—'],
          ['Добавлен', fmt(c.created)],
        ].map(([label, v]) => (
          <div key={label}>
            <small>{label}</small>
            {v}
          </div>
        ))}
        {c.notes && <p>{c.notes}</p>}
      </section>
      <section className="panel">
        <div className="sectionHead">
          <h2>Обращения · {rows.length}</h2>
        </div>
        <TicketsTable rows={rows} />
      </section>
    </>
  )
}
export function Users() {
  const { users, open } = useApp(),
    me = useMe(),
    admin = me.role === roles[0]
  const [q, set] = useState('')
  const rows = users.filter((u) => contains(u.name + ' ' + u.email + ' ' + u.role, q))
  return (
    <>
      <Title
        actions={
          admin && (
            <button className="btn primary" onClick={() => open('user')}>
              <Plus size={18} />
              Добавить пользователя
            </button>
          )
        }
      >
        Пользователи
      </Title>
      <section className="panel">
        <div className="filters">
          <InputSearch value={q} change={set} placeholder="Имя, почта или роль" />
        </div>
        {rows.map((u) => (
          <button
            className="userRow"
            key={u.id}
            onClick={() => (u.id === me.id ? open('profile') : open('user', u.id))}
          >
            <Avatar user={u} size={42} />
            <span>
              {u.name}
              {me.id === u.id ? ' (вы)' : ''}
              <small>{u.email}</small>
            </span>
            <span className="tag">{u.role}</span>
            {admin && <Pencil size={16} />}
          </button>
        ))}
        {!rows.length && <Empty />}
      </section>
    </>
  )
}
function eventText(e: Activity) {
  return (
    (e.kind === 'file' ? 'Прикреплён файл · ' : e.kind === 'comment' ? 'Комментарий · ' : '') + e.body
  )
}
export function Events() {
  const { events, userById, tickets, load, notify } = useApp(),
    go = useNavigate()
  const [only, set] = useState(false)
  const rows = events.filter((e) => !only || !e.read)
  async function read(e?: Activity) {
    try {
      await api('reads', { event: e?.id })
      await load()
      if (e) go('/tickets/' + e.ticket)
    } catch (err) {
      notify(errorText(err))
    }
  }
  return (
    <>
      <Title
        actions={
          <button className="btn" onClick={() => read()} disabled={!events.some((e) => !e.read)}>
            <CheckCheck size={18} />
            Прочитать все
          </button>
        }
      >
        Уведомления
      </Title>
      <section className="panel">
        <div className="tabs">
          {['Все события', 'Непрочитанные'].map((m, i) => (
            <button key={m} className={+only === i ? 'active' : ''} onClick={() => set(!!i)}>
              {m}
            </button>
          ))}
        </div>
        {rows.map((e) => (
          <button className={'eventRow ' + (!e.read ? 'unread' : '')} key={e.id} onClick={() => read(e)}>
            <Avatar user={userById[e.actor]} size={36} />
            <div>
              <b>
                #{e.ticket} · {tickets.find((t) => t.id === e.ticket)?.title}
              </b>
              <p>{eventText(e)}</p>
              <small>
                {userById[e.actor]?.name} · {dateTime(e.created)}
              </small>
            </div>
          </button>
        ))}
        {!rows.length && <Empty>Нет новых событий</Empty>}
      </section>
    </>
  )
}
export function TicketPage() {
  const id = Number(useParams().id),
    edit = useEdit(),
    { userById, clientById, users, load, notify, events } = useApp()
  const [ticket, set] = useState<Detail>(),
    [error, fail] = useState(''),
    [body, write] = useState(''),
    [busy, wait] = useState(false),
    [tab, select] = useState(0)
  const file = useRef<HTMLInputElement>(null)
  const path = 'tickets/' + id
  const refresh = async () => {
    try {
      set(await api(path))
    } catch (e) {
      fail(errorText(e))
    }
  }
  useEffect(() => {
    refresh()
  }, [id, events[0]?.id])
  async function editTicket(extra: string, patch: unknown) {
    wait(true)
    try {
      await api(path + extra, patch)
      if (extra === '/comment') write('')
      if (extra) select(0)
      await Promise.all([refresh(), load()])
    } catch (e) {
      notify(errorText(e))
    } finally {
      wait(false)
    }
  }
  if (!ticket) return <Empty>{error || 'Загрузка…'}</Empty>
  const client = clientById[ticket.client]
  const rows = ticket.events.filter(
    (e) =>
      tab === 0 ||
      (tab === 1
        ? e.kind === 'comment'
        : tab === 2
          ? e.kind === 'file'
          : !['comment', 'file'].includes(e.kind)),
  )
  return (
    <>
      <Back to="/tickets">Обращения</Back>
      <Title actions={<Status value={ticket.status} />}>
        #{id} · {ticket.title}
      </Title>
      <div className="details">
        <div className="stack">
          <section className="panel pad">
            <h2>Описание</h2>
            <p>{ticket.description || 'Без описания'}</p>
            <small>Создано · {dateTime(ticket.created)}</small>
          </section>
          <section className="panel">
            <div className="tabs">
              {['Все события', 'Комментарии', 'Вложения', 'История'].map((m, i) => (
                <button className={tab === i ? 'active' : ''} key={m} onClick={() => select(i)}>
                  {m}
                </button>
              ))}
            </div>
            {edit && (
              <div className="comment">
                <textarea
                  maxLength={4000}
                  placeholder="Добавить комментарий…"
                  value={body}
                  onChange={(e) => write(e.target.value)}
                />
                <div className="actions">
                  <input
                    type="file"
                    hidden
                    ref={file}
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (!f) return
                      e.target.value = ''
                      if (f.size > 10485760) return notify('Максимальный размер файла 10 МБ')
                      const data = new FormData()
                      data.append('file', f)
                      editTicket('/attachment', data)
                    }}
                  />
                  <button className="btn" disabled={busy} onClick={() => file.current?.click()}>
                    <Paperclip size={16} />
                    Прикрепить
                  </button>
                  <button
                    className="btn primary"
                    disabled={busy || !body.trim()}
                    onClick={() => editTicket('/comment', { body })}
                  >
                    <Send size={16} />
                    Отправить
                  </button>
                </div>
              </div>
            )}
            {rows
              .slice()
              .reverse()
              .map((e) => (
                <div key={e.id} className="entry">
                  <Avatar user={userById[e.actor]} size={34} />
                  <div>
                    <b>{userById[e.actor]?.name}</b>
                    <small>{dateTime(e.created)}</small>
                    {e.kind === 'file' ? (
                      <a className="more file" href={'/api/attachments/' + e.id} download>
                        <FileText size={17} />
                        {e.body}
                      </a>
                    ) : (
                      <p>{e.body}</p>
                    )}
                  </div>
                </div>
              ))}
            {!rows.length && <Empty>Нет записей</Empty>}
          </section>
        </div>
        <section className="panel stack pad">
          <h2>Параметры</h2>
          <label>
            Статус
            <Select
              disabled={!edit || busy}
              label="Статус"
              value={ticket.status}
              change={(status) => editTicket('', { status })}
              options={statuses}
            />
          </label>
          <label>
            Приоритет
            <Select
              disabled={!edit || busy}
              label="Приоритет"
              value={ticket.priority}
              change={(priority) => editTicket('', { priority })}
              options={priorities}
            />
          </label>
          <label>
            Исполнитель
            <Select
              disabled={!edit || busy}
              label="Исполнитель"
              value={String(ticket.assignee || 0)}
              change={(v) => editTicket('', { assignee: +v || null })}
              options={[
                ['0', 'Не назначен'],
                ...users
                  .filter((u) => u.role !== roles[2] || u.id === ticket.assignee)
                  .map((u) => [String(u.id), u.name]),
              ]}
            />
          </label>
          <div className="clientSummary">
            <small>Клиент</small>
            <Link className="more" to={'/clients/' + ticket.client}>
              {client?.name}
            </Link>
            <p>
              {client?.contact}
              <br />
              {client?.email}
              <br />
              {client?.phone}
            </p>
          </div>
        </section>
      </div>
    </>
  )
}
