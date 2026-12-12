import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import {
  api,
  close,
  contains,
  errorText,
  priorities,
  roles,
  segments,
  statuses,
  useApp,
  useMe,
} from './store'
import { Empty, Status } from './ui'

function GlobalSearch() {
  const { clients, tickets } = useApp()
  const [query, set] = useState('')
  const companies = clients
    .filter((c) => contains([c.name, c.contact, c.phone, c.email].join(' '), query))
    .slice(0, 5)
  const requests = tickets.filter((t) => contains('#' + t.id + ' ' + t.title, query)).slice(0, 5)
  const go = useNavigate()
  return (
    <div className="searchbox">
      <div className="row">
        <Search size={20} />
        <input
          autoFocus
          placeholder="Найти обращение или клиента"
          value={query}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              if (requests.length) go('/tickets/' + requests[0].id)
              else if (companies.length) go('/clients/' + companies[0].id)
            }
          }}
        />
        <button type="button" onClick={close}>
          <X size={20} />
        </button>
      </div>
      {requests.length > 0 && <h3>Обращения</h3>}
      {requests.map((t) => (
        <Link key={t.id} to={'/tickets/' + t.id}>
          <small>#{t.id}</small>
          <span>{t.title}</span>
          <Status value={t.status} />
        </Link>
      ))}
      {companies.length > 0 && <h3>Клиенты</h3>}
      {companies.map((c) => (
        <Link key={c.id} to={'/clients/' + c.id}>
          <span>{c.name}</span>
          <small>{c.contact}</small>
        </Link>
      ))}
      {!companies.length && !requests.length && <Empty />}
    </div>
  )
}
function ClientSelect({ id }: { id?: number }) {
  const { clientById, clients } = useApp()
  const [value, set] = useState(id ? clientById[id]?.name || '' : ''),
    [chosen, pick] = useState(id),
    [show, open] = useState(false)
  const results = clients
    .filter((c) => contains(c.name + ' ' + c.email + ' ' + c.contact, value))
    .slice(0, 15)
  return (
    <div
      className="picker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) open(false)
      }}
    >
      <label>
        Клиент
        <input
          autoComplete="off"
          placeholder="Начните вводить название или почту"
          value={value}
          required
          onFocus={() => open(true)}
          onChange={(e) => {
            set(e.target.value)
            pick(undefined)
            open(true)
          }}
        />
      </label>
      <input type="hidden" name="client" value={chosen || ''} />
      {show && (
        <div className="menu">
          {results.map((c) => (
            <button
              type="button"
              key={c.id}
              onClick={() => {
                pick(c.id)
                set(c.name)
                open(false)
              }}
            >
              {c.name}
              <small>{c.email}</small>
            </button>
          ))}
          {!results.length && <p>Клиент не найден</p>}
        </div>
      )}
    </div>
  )
}
const descriptions = [
  'Управление пользователями, клиентами и обращениями. Доступ ко всем отчётам.',
  'Работа с клиентами и обращениями, просмотр пользователей и экспорт отчётов.',
  'Просмотр данных и экспорт отчётов. Можно редактировать только свой профиль.',
]
function Field({
  label,
  name,
  type = 'text',
  value,
  required = true,
  children,
}: {
  label: string
  name: string
  type?: string
  value?: string
  required?: boolean
  children?: ReactNode
}) {
  return (
    <label>
      {label}
      {children || (
        <input
          name={name}
          defaultValue={value}
          required={required}
          type={type}
          minLength={type === 'password' ? 10 : undefined}
          maxLength={type === 'tel' ? 40 : type === 'password' ? 128 : 150}
          autoComplete={type === 'password' ? 'new-password' : 'off'}
        />
      )}
    </label>
  )
}
function Options({
  label,
  name,
  value,
  items,
}: {
  label: string
  name: string
  value?: string
  items: string[]
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value}>
        {items.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  )
}
export default function Popup() {
  const { popup, load, users, clientById, userById, notify, open, clients, demo } = useApp()
  const { type, id } = popup!,
    me = useMe(),
    navigate = useNavigate()
  const client = clientById[id || 0],
    u = type === 'profile' ? me : userById[id || 0]
  const readOnly = type === 'user' && me.role !== roles[0]
  const [role, setRole] = useState(u?.role || roles[1]),
    [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const modal = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = modal.current!
    el.showModal()
    return () => el.close()
  }, [])
  const title = {
    profile: 'Настройки профиля',
    ticket: 'Новое обращение',
    client: id ? 'Редактировать клиента' : 'Новый клиент',
    user: id ? 'Профиль пользователя' : 'Новый пользователь',
    help: 'Помощь',
    search: 'Поиск',
  }[type]
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const values = Object.fromEntries(new FormData(e.currentTarget)) as Record<
      string,
      string | number | null
    >
    if (type === 'ticket') {
      if (!values.client) return fail('Выберите клиента из списка')
      values.client = Number(values.client)
      values.assignee = Number(values.assignee) || null
    }
    if (!values.password) delete values.password
    const path = type === 'profile' ? 'profile' : type + 's' + (type !== 'ticket' && id ? '/' + id : '')
    try {
      wait(true)
      fail('')
      const result = await api(path, values)
      await load()
      close()
      if (type === 'ticket' || type === 'client') navigate('/' + type + 's/' + result.id)
      notify(type === 'ticket' ? 'Обращение создано' : 'Данные сохранены')
    } catch (e) {
      fail(errorText(e))
    } finally {
      wait(false)
    }
  }
  return (
    <dialog
      ref={modal}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      {type === 'search' ? (
        <GlobalSearch />
      ) : (
        <form className="stack" onSubmit={submit}>
          <div className="row">
            <h2>{title}</h2>
            <button className="icon" aria-label="Закрыть" type="button" onClick={close}>
              <X size={20} />
            </button>
          </div>
          {type === 'help' && (
            <div className="help">
              {demo && import.meta.env.VITE_SOURCE_ARCHIVE === '1' && (
                <p>
                  <a className="more" download href="/forma.zip">
                    Скачать исходный код проекта (ZIP)
                  </a>
                </p>
              )}
              <h3>Как создать обращение?</h3>
              <p>
                Добавьте клиента в разделе «Клиенты». Нажмите «Создать обращение», выберите клиента,
                укажите тему, исполнителя и приоритет.
              </p>
              <h3>Где посмотреть изменения?</h3>
              <p>
                Откройте обращение и выберите «История». В карточку можно добавить комментарий и
                прикрепить файл размером до 10 МБ. Последние 100 событий доступны в разделе
                «Уведомления».
              </p>
              <h3>Как сравниваются показатели?</h3>
              <p>
                На дашборде учитываются обращения и клиенты, созданные за выбранные дни. Статус берётся
                на текущий момент. Проценты показывают изменение относительно предыдущего периода той же
                длины.
              </p>
              <h3>Как найти запись?</h3>
              <p>Нажмите Ctrl + K или ⌘ K и введите номер обращения, тему или данные клиента.</p>
              {demo && (
                <p className="hint">
                  Деморежим с тестовыми данными. Не вводите реальные персональные данные.
                </p>
              )}
            </div>
          )}
          {type === 'ticket' &&
            (clients.length ? (
              <>
                <Field label="Тема обращения" name="title" />
                <ClientSelect id={id} />
                <label>
                  Описание
                  <textarea name="description" rows={4} maxLength={8000} />
                </label>
                <div className="pair">
                  <Options label="Статус" name="status" items={statuses} />
                  <Options label="Приоритет" name="priority" items={priorities} value={priorities[1]} />
                </div>
                <label>
                  Исполнитель
                  <select name="assignee">
                    <option value="">Не назначен</option>
                    {users
                      .filter((u) => u.role !== roles[2])
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                  </select>
                </label>
              </>
            ) : (
              <button className="btn primary" type="button" onClick={() => open('client')}>
                Сначала добавьте клиента
              </button>
            ))}
          {type === 'client' && (
            <>
              <Field label="Имя или название компании" name="name" value={client?.name} />
              <Field label="Контактное лицо" name="contact" value={client?.contact} />
              <div className="pair">
                <Field label="Электронная почта" name="email" type="email" value={client?.email} />
                <Field label="Телефон" name="phone" type="tel" required={false} value={client?.phone} />
              </div>
              <Options
                label="Сегмент"
                name="segment"
                items={segments}
                value={client?.segment || segments[1]}
              />
              <label>
                Заметки
                <textarea name="notes" maxLength={5000} defaultValue={client?.notes} />
              </label>
            </>
          )}
          {(type === 'user' || type === 'profile') && (
            <>
              <fieldset disabled={readOnly} className="stack">
                <Field label="Имя и фамилия" name="name" value={u?.name} />
                <div className="pair">
                  <Field label="Электронная почта" name="email" type="email" value={u?.email} />
                  <Field label="Телефон" name="phone" type="tel" required={false} value={u?.phone} />
                </div>
                <label>
                  Роль
                  <select
                    name="role"
                    disabled={type === 'profile'}
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  >
                    {roles.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <div className="hint">{descriptions[roles.indexOf(role)]}</div>
                {!readOnly && !(demo && u?.id === 1) && (
                  <>
                    {type === 'profile' && (
                      <Field
                        label="Текущий пароль для смены пароля"
                        name="current"
                        type="password"
                        required={false}
                      />
                    )}
                    <Field
                      label={(u ? 'Новый пароль' : 'Пароль') + ' (минимум 10 символов)'}
                      type="password"
                      name="password"
                      required={!u}
                    />
                  </>
                )}
              </fieldset>
            </>
          )}
          {error && <div className="error">{error}</div>}
          {!readOnly && type !== 'help' && !(type === 'ticket' && !clients.length) && (
            <div className="actions">
              <button type="button" className="btn" onClick={close}>
                Отмена
              </button>
              <button className="btn primary" disabled={busy}>
                {type === 'ticket' ? 'Создать обращение' : 'Сохранить'}
              </button>
            </div>
          )}
        </form>
      )}
    </dialog>
  )
}
