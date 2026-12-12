import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Plus,
  Search,
  X,
  Check,
} from 'lucide-react'
import {
  useApp,
  useEdit,
  priorities,
  statuses,
  initials,
  dateTime,
  num,
  type User,
  type Ticket,
} from './store'

export function Avatar({ user, size = 28 }: { user?: User; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {user?.photo ? <img src={'/people/' + user.photo + '.jpg'} alt="" /> : initials(user?.name || '—')}
    </span>
  )
}
export function Agent({ id }: { id: number | null }) {
  const u = useApp((s) => (id ? s.userById[id] : null))
  return u ? (
    <span className="agent">
      <Avatar user={u} size={26} />
      {u.name.split(' ')[0]} {u.name.split(' ')[1]?.[0]}
      {u.name.includes(' ') ? '.' : ''}
    </span>
  ) : (
    <span className="muted">Не назначен</span>
  )
}
export function Status({ value }: { value: string }) {
  return (
    <span className={'status s' + statuses.indexOf(value)}>
      <i />
      {value}
    </span>
  )
}
export function Priority({ value }: { value: string }) {
  return (
    <span className={'priority p' + priorities.indexOf(value)}>
      <span>
        <i />
        <i />
        <i />
      </span>
      {value}
    </span>
  )
}
export function NewTicket({ client }: { client?: number }) {
  const edit = useEdit(),
    open = useApp((s) => s.open)
  return edit ? (
    <button className="btn primary" onClick={() => open('ticket', client)}>
      <Plus size={19} />
      Создать обращение
    </button>
  ) : null
}
export function Title({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="title">
      <h1>{children}</h1>
      <div className="actions">{actions}</div>
    </div>
  )
}
export function Empty({ children = 'Ничего не найдено' }: { children?: ReactNode }) {
  return (
    <div className="empty">
      <Inbox size={30} />
      {children}
    </div>
  )
}
export function InputSearch({
  value,
  change,
  placeholder = 'Поиск',
}: {
  value: string
  change: (val: string) => void
  placeholder?: string
}) {
  return (
    <div className="inputsearch">
      <Search size={17} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
      {value && (
        <button aria-label="Очистить" onClick={() => change('')}>
          <X size={15} />
        </button>
      )}
    </div>
  )
}
export function Select({
  value,
  change,
  options,
  label,
  disabled = false,
}: {
  value: string
  change: (val: string) => void
  options: (string | string[])[]
  label: string
  disabled?: boolean
}) {
  return (
    <div className="select">
      <select
        disabled={disabled}
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {options.map((o) => {
          const [key, label] = typeof o === 'string' ? [o, o] : o
          return (
            <option value={key} key={key}>
              {label}
            </option>
          )
        })}
      </select>
      <ChevronDown size={15} />
    </div>
  )
}
export function Drop({
  label,
  items,
  choose,
  selected,
  className = '',
}: {
  label: ReactNode
  items: string[]
  choose: (i: number) => void
  selected?: number
  className?: string
}) {
  const [show, set] = useState(false),
    ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const out = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) set(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') set(false)
    }
    document.addEventListener('pointerdown', out)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', out)
      document.removeEventListener('keydown', esc)
    }
  }, [])
  return (
    <div ref={ref} className={'drop ' + className}>
      <button className="btn" aria-expanded={show} onClick={() => set(!show)}>
        {label}
        <ChevronDown size={16} />
      </button>
      {show && (
        <div className="menu">
          {items.map((m, i) => (
            <button
              type="button"
              className={selected === i ? 'chosen' : ''}
              key={m}
              onClick={() => {
                choose(i)
                set(false)
              }}
            >
              {m}
              {selected === i && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export function Paging({
  page,
  set,
  total,
  size = 15,
}: {
  page: number
  set: (p: number) => void
  total: number
  size?: number
}) {
  if (total <= size) return null
  return (
    <div className="pagination">
      <span>
        {num(page * size + 1)}–{num(Math.min(total, (page + 1) * size))} из {num(total)}
      </span>
      <button aria-label="Назад" disabled={!page} onClick={() => set(page - 1)}>
        <ChevronLeft size={17} />
      </button>
      <button aria-label="Вперёд" disabled={(page + 1) * size >= total} onClick={() => set(page + 1)}>
        <ChevronRight size={17} />
      </button>
    </div>
  )
}
export function TicketsTable({ rows, recent = false }: { rows: Ticket[]; recent?: boolean }) {
  const clients = useApp((s) => s.clientById),
    navigate = useNavigate()
  const [page, set] = useState(0)
  const index = page * 15 >= rows.length ? 0 : page
  const query = useLocation().search
  useEffect(() => set(0), [query])
  return (
    <>
      {recent && (
        <div className="sectionHead">
          <h2>Последние обращения</h2>
          <Link className="more" to="/tickets">
            Все обращения <ArrowRight size={17} />
          </Link>
        </div>
      )}
      {rows.length ? (
        <>
          <div className="overflow">
            <table className={recent ? 'tickets recent' : 'tickets'}>
              <thead>
                <tr>
                  {[
                    '№',
                    'Тема обращения',
                    'Клиент',
                    'Статус',
                    'Приоритет',
                    'Исполнитель',
                    'Создано',
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(index * 15, index * 15 + 15).map((t) => (
                  <tr key={t.id} onClick={() => navigate('/tickets/' + t.id)}>
                    <td className="muted">#{t.id}</td>
                    <td>
                      <Link to={'/tickets/' + t.id} title={t.title}>
                        {t.title}
                      </Link>
                    </td>
                    <td>
                      <Link onClick={(e) => e.stopPropagation()} to={'/clients/' + t.client}>
                        {clients[t.client]?.name}
                      </Link>
                    </td>
                    <td>
                      <Status value={t.status} />
                    </td>
                    <td>
                      <Priority value={t.priority} />
                    </td>
                    <td>
                      <Agent id={t.assignee} />
                    </td>
                    <td className="muted" title={dateTime(t.created)}>
                      {dateTime(t.created, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Paging page={index} set={set} total={rows.length} />
        </>
      ) : (
        <Empty />
      )}
    </>
  )
}
