import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, Navigate } from 'react-router-dom'
import {
  Bell,
  ChartNoAxesCombined,
  Check,
  CircleHelp,
  LayoutDashboard,
  Menu,
  Search,
  Settings,
  Ticket,
  UsersRound,
  ContactRound,
  X,
  PanelLeft,
} from 'lucide-react'
import '@fontsource-variable/inter'
import './styles.css'
import { api, useApp, useMe, errorText, close } from './store'
import { Avatar, Drop } from './ui'
import Dashboard from './Dashboard'
import { Clients, ClientPage, Tickets, TicketPage, Users, Events } from './pages'
import Popup from './Popup'

const nav = [
  ['', 'Дашборд', LayoutDashboard],
  ['clients', 'Клиенты', UsersRound],
  ['tickets', 'Обращения', Ticket],
  ['users', 'Пользователи', ContactRound],
  ['reports', 'Отчёты', ChartNoAxesCombined],
  ['notifications', 'Уведомления', Bell],
] as const
function Brand() {
  return (
    <Link to="/" className="brand">
      <img src="/mark.svg" alt="" />
      Forma
    </Link>
  )
}
function Shell() {
  const { events, popup, open, toast, notify, load } = useApp()
  const me = useMe(),
    location = useLocation()
  const [mobile, show] = useState(false),
    [mini, collapse] = useState(false)
  const unread = events.filter((e) => !e.read).length
  useEffect(() => {
    close()
    show(false)
    window.scrollTo(0, 0)
    document.title =
      (nav.find((n) => n[0] === location.pathname.split('/')[1])?.[1] || 'Дашборд') + ' · Forma CRM'
  }, [location])
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyK') {
        e.preventDefault()
        if (!useApp.getState().popup) open('search')
      }
      if (e.key === 'Escape') {
        close()
        show(false)
      }
    }
    window.addEventListener('keydown', keys)
    const timer = setInterval(async () => {
      if (document.hidden) return
      const last = useApp.getState().events[0]?.id
      try {
        await useApp.getState().poll()
        if (last !== useApp.getState().events[0]?.id) await load()
      } catch {
        notify('Не удалось обновить уведомления')
      }
    }, 30000)
    return () => {
      clearInterval(timer)
      window.removeEventListener('keydown', keys)
    }
  }, [])
  async function action(i: number) {
    if (i === 0) return open('profile')
    try {
      await api('logout', {})
      window.location.assign('/')
    } catch (e) {
      notify(errorText(e))
    }
  }
  return (
    <div className={'shell ' + (mobile ? 'mobile ' : '') + (mini ? 'mini' : '')}>
      {mobile && <button className="shade" aria-label="Закрыть меню" onClick={() => show(false)} />}
      <aside>
        <div className="brandRow">
          <Brand />
          <button className="mobileBtn" onClick={() => show(false)} aria-label="Закрыть">
            <X />
          </button>
        </div>
        <nav>
          {nav.map(([url, label, Icon]) => (
            <NavLink key={url} end={!url} title={label} to={'/' + url}>
              <Icon />
              <span>{label}</span>
              {url === 'notifications' && unread > 0 && <b>{unread}</b>}
            </NavLink>
          ))}
        </nav>
        <div className="spacer" />
        <div className="secondary">
          <button onClick={() => open('profile')} title="Настройки">
            <Settings />
            <span>Настройки</span>
          </button>
          <button onClick={() => open('help')} title="Помощь">
            <CircleHelp />
            <span>Помощь</span>
          </button>
        </div>
        <div className="art" />
      </aside>
      <div className="workspace">
        <header>
          <button className="mobileBtn icon" onClick={() => show(true)} aria-label="Меню">
            <Menu />
          </button>
          <button
            className="collapse icon"
            onClick={() => collapse(!mini)}
            aria-label="Свернуть или развернуть меню"
          >
            <PanelLeft size={20} />
          </button>
          <button className="globalSearch" onClick={() => open('search')}>
            <Search size={18} />
            <span>Поиск по CRM</span>
            <kbd>⌘ K</kbd>
          </button>
          <Link to="/notifications" className="bell icon" aria-label="Уведомления">
            <Bell size={21} />
            {unread > 0 && <i />}
          </Link>
          <div className="divider" />
          <Drop
            className="account"
            label={
              <>
                <Avatar user={me} size={37} />
                <span className="accountText">
                  {me.name}
                  <small>{me.role}</small>
                </span>
              </>
            }
            items={['Мой профиль', 'Выйти']}
            choose={action}
          />
        </header>
        <main>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/tickets" element={<Tickets key="list" />} />
            <Route path="/tickets/:id" element={<TicketPage key={location.pathname} />} />
            <Route path="/clients" element={<Clients />} />
            <Route path="/clients/:id" element={<ClientPage />} />
            <Route path="/reports" element={<Tickets report key="report" />} />
            <Route path="/users" element={<Users />} />
            <Route path="/notifications" element={<Events />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      {popup && <Popup key={popup.type} />}
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
        </div>
      )}
    </div>
  )
}
function Login() {
  const { demo, load } = useApp()
  const [error, set] = useState('')
  async function login(data: object) {
    try {
      await api('login', data)
      await load()
    } catch (e) {
      set(errorText(e))
    }
  }
  return (
    <div className="center">
      <form
        className="panel login stack"
        onSubmit={(e) => {
          e.preventDefault()
          login(Object.fromEntries(new FormData(e.currentTarget)))
        }}
      >
        <Brand />
        <h2>Вход в систему</h2>
        <label>
          Электронная почта
          <input type="email" name="email" autoComplete="email" required />
        </label>
        <label>
          Пароль
          <input type="password" name="password" autoComplete="current-password" required />
        </label>
        {error && <div className="error">{error}</div>}
        <button className="btn primary">Войти</button>
        {demo && (
          <button className="btn" type="button" onClick={() => login({ demo: true })}>
            Войти в деморежим
          </button>
        )}
      </form>
    </div>
  )
}
function App() {
  const { me, ready, error, load } = useApp()
  useEffect(() => {
    load()
  }, [])
  if (!ready)
    return (
      <div className="center">
        {error ? (
          <div className="stack">
            {error}
            <button onClick={load} className="btn">
              Повторить
            </button>
          </div>
        ) : (
          <Brand />
        )}
      </div>
    )
  return me ? <Shell /> : <Login />
}
createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
