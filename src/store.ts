import { create } from 'zustand'
import { format, isToday, isYesterday, subDays } from 'date-fns'
import { ru } from 'date-fns/locale'
export const statuses = ['Новое', 'В работе', 'Ожидает', 'Решено']
export const priorities = ['Высокий', 'Средний', 'Низкий']
export const roles = ['Администратор', 'Менеджер', 'Наблюдатель']
export const segments = ['VIP', 'Малый бизнес', 'Средний бизнес', 'Корпоративный']
export const colors = ['#ff681f', '#4285f7', '#9967f9', '#1db984']
export type User = {
  id: number
  name: string
  role: string
  email: string
  phone: string
  photo: number | null
}
export type Client = {
  id: number
  name: string
  email: string
  phone: string
  contact: string
  notes: string
  segment: string
  created: string
}
export type Ticket = {
  id: number
  title: string
  client: number
  priority: string
  status: string
  assignee: number | null
  created: string
}
export type Activity = {
  id: number
  kind: string
  actor: number
  body: string
  ticket: number
  created: string
  read: boolean
}
export type Detail = Ticket & { events: Activity[]; description: string }
export type Popup = { type: 'user' | 'client' | 'ticket' | 'profile' | 'help' | 'search'; id?: number }
type Data = { me: number; demo: boolean; clients: Client[]; tickets: Ticket[]; users: User[] }
type Store = Data & {
  ready: boolean
  error: string
  events: Activity[]
  popup: Popup | null
  toast: string
  clientById: Record<number, Client>
  userById: Record<number, User>
  load: () => Promise<void>
  poll: () => Promise<void>
  open: (type: Popup['type'], id?: number) => void
  notify: (m: string) => void
}
let timer: number
export async function api(path: string, body?: unknown) {
  const file = body instanceof FormData
  const resp = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Forma': '1', ...(file ? {} : { 'Content-Type': 'application/json' }) },
    body: file ? body : JSON.stringify(body),
  })
  const data = await resp.json()
  if (!resp.ok) {
    if (resp.status === 401 && path !== 'login') {
      useApp.setState({ me: 0, ready: true, demo: data.demo, popup: null })
    }
    throw new Error(data.error || 'Ошибка запроса')
  }
  return data
}
export const useApp = create<Store>((set, get) => ({
  ready: false,
  error: '',
  clients: [],
  users: [],
  tickets: [],
  me: 0,
  demo: false,
  events: [],
  popup: null,
  toast: '',
  clientById: {},
  userById: {},
  open: (type, id) => set({ popup: { type, id } }),
  notify: (toast) => {
    window.clearTimeout(timer)
    set({ toast })
    timer = window.setTimeout(() => set({ toast: '' }), 3000)
  },
  poll: async () => {
    if (get().me) set({ events: await api('events') })
  },
  load: async () => {
    try {
      let data: Data & { auto?: boolean } = await api('data')
      if (!data.me && data.auto) {
        await api('login', { demo: true })
        data = await api('data')
        if (!data.me) throw Error('Разрешите cookie для работы CRM')
      }
      if (!data.me) {
        set({ me: 0, demo: data.demo, ready: true, popup: null })
        return
      }
      set({
        ...data,
        ready: true,
        error: '',
        clientById: Object.fromEntries(data.clients.map((c) => [c.id, c])),
        userById: Object.fromEntries(data.users.map((u) => [u.id, u])),
      })
      await get().poll()
    } catch (err) {
      if (!get().ready) set({ error: (err as Error).message })
      else if (get().me) get().notify('Не удалось обновить данные')
    }
  },
}))
export const close = () => useApp.setState({ popup: null })
export const useMe = () => useApp((s) => s.userById[s.me])
export const useEdit = () => useMe().role !== roles[2]
export const num = (n: number) => n.toLocaleString('ru-RU')
export const fmt = (d: string | Date, pattern = 'd MMM yyyy') =>
  format(new Date(d), pattern, { locale: ru }).replace(/\./g, '')
export const keyDay = (d: string | Date) => fmt(d, 'yyyy-MM-dd')
export const since = (n: number) => keyDay(subDays(new Date(), n - 1))
export function dateTime(d: string, short = false) {
  const time = fmt(d, 'HH:mm')
  if (isToday(d)) return short ? time : 'Сегодня, ' + time
  if (isYesterday(d)) return short ? 'Вчера' : 'Вчера, ' + time
  return short ? fmt(d, 'd MMM') : fmt(d, 'd MMM yyyy, HH:mm')
}
export const initials = (name: string) =>
  name
    .split(' ')
    .map((s) => s[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
export const contains = (s: string, q: string) => s.toLowerCase().includes(q.trim().toLowerCase())
export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Произошла ошибка')
