import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  CalendarDays,
  ArrowDownRight,
  ArrowUpRight,
  Inbox,
  Clock3,
  CircleCheck,
  UsersRound,
} from 'lucide-react'
import { subDays } from 'date-fns'
import { colors, fmt, keyDay, num, since, statuses, useApp } from './store'
import { Title, NewTicket, Drop, TicketsTable, Empty } from './ui'

function Spark({ values, color, id }: { values: number[]; color: string; id: number }) {
  const max = Math.max(...values),
    min = Math.min(...values)
  const pts = values.map((v, i) => [
    (i * 100) / (values.length - 1),
    34 - (30 * (v - min)) / (max - min || 1),
  ])
  const line = pts
    .map(([x, y], i) => {
      if (!i) return 'M0 ' + y
      const [px, py] = pts[i - 1],
        m = (x + px) / 2
      return 'C' + m + ' ' + py + ' ' + m + ' ' + y + ' ' + x + ' ' + y
    })
    .join(' ')
  return (
    <svg className="spark" viewBox="0 0 100 44" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={'g' + id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor={color} stopOpacity=".23" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={line + ' L100 44 H0Z'} fill={'url(#g' + id + ')'} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}
const labels = ['Всего обращений', 'В работе', 'Решено', 'Новые клиенты']
const periods = [7, 14, 30]
const order = [0, 1, 3, 2]
const statusLabels = ['Новые', 'В работе', 'Ожидают', 'Решённые']
const groups = ['По дням', 'По неделям']
const sum = (values: number[]) => values.reduce((s, n) => s + n, 0)
function Dashboard() {
  const { tickets, clients } = useApp()
  const [days, period] = useState(14)
  const [group, change] = useState(0)
  const { recent, counts, metrics, data } = useMemo(() => {
    const today = new Date()
    const daily = Array.from({ length: days * 2 }, (_, i) => ({
      date: keyDay(subDays(today, days * 2 - i - 1)),
      values: [0, 0, 0, 0],
    }))
    const byDay = Object.fromEntries(daily.map((d) => [d.date, d.values]))
    const counts = [0, 0, 0, 0],
      recent = []
    for (const t of tickets) {
      const key = keyDay(t.created),
        v = byDay[key]
      if (!v) continue
      v[0]++
      if (t.status === statuses[1]) v[1]++
      if (t.status === statuses[3]) v[2]++
      if (key >= daily[days].date) {
        counts[statuses.indexOf(t.status)]++
        if (recent.length < 6) recent.push(t)
      }
    }
    for (const c of clients) {
      const v = byDay[keyDay(c.created)]
      if (v) v[3]++
    }
    const metrics = labels.map((_, i) => {
      const values = daily.slice(days).map((d) => d.values[i]),
        total = sum(values),
        past = sum(daily.slice(0, days).map((d) => d.values[i]))
      return { values, total, delta: past ? ((total - past) * 100) / past : null }
    })
    const data = []
    const step = group ? 7 : 1
    for (let i = days; i < daily.length; i += step) {
      const part = daily.slice(i, i + step)
      data.push({
        date:
          fmt(part[0].date + 'T12:00', 'd MMM') +
          (group ? ' – ' + fmt(part.at(-1)!.date + 'T12:00', 'd MMM') : ''),
        created: sum(part.map((d) => d.values[0])),
        solved: sum(part.map((d) => d.values[2])),
      })
    }
    return { recent, counts, metrics, data }
  }, [tickets, clients, days, group])
  const query = '?from=' + since(days) + '&to=' + since(1)
  return (
    <>
      <Title
        actions={
          <>
            <Drop
              className="period"
              label={
                <>
                  <CalendarDays size={17} />
                  Последние {days} дней
                </>
              }
              items={periods.map((p) => 'Последние ' + p + ' дней')}
              selected={periods.indexOf(days)}
              choose={(i) => {
                period(periods[i])
                change(0)
              }}
            />
            <NewTicket />
          </>
        }
      >
        Дашборд
      </Title>
      <div className="metrics">
        {metrics.map(({ total, values, delta }, i) => {
          const Icon = [Inbox, Clock3, CircleCheck, UsersRound][i],
            color = colors[order[i]],
            Trend = delta !== null && delta < 0 ? ArrowDownRight : ArrowUpRight
          return (
            <Link
              key={i}
              to={
                i === 3
                  ? '/clients' + query
                  : '/tickets' + query + (i ? '&status=' + encodeURIComponent(statuses[order[i]]) : '')
              }
              className="panel metric"
            >
              <div className="metricLabel">
                <span style={{ color, background: color + '19' }}>
                  <Icon size={20} />
                </span>
                {labels[i]}
              </div>
              <div className="metricBody">
                <div>
                  <strong>{num(total)}</strong>
                  <span
                    title={'По сравнению с предыдущими ' + days + ' днями'}
                    className={'trend ' + (delta !== null && delta < 0 ? 'negative' : '')}
                  >
                    {delta === null ? (
                      '—'
                    ) : (
                      <>
                        <Trend size={15} />
                        {Math.abs(delta).toLocaleString('ru-RU', { maximumFractionDigits: 1 })}%
                      </>
                    )}
                  </span>
                </div>
                <Spark values={values} color={color} id={i} />
              </div>
            </Link>
          )
        })}
      </div>
      <div className="charts">
        <section className="panel dynamics">
          <div className="sectionHead">
            <h2>Динамика обращений</h2>
            <Drop
              className="small"
              label={groups[group]}
              items={groups}
              choose={change}
              selected={group}
            />
          </div>
          <div className="legend">
            {['Создано', 'Решено'].map((m, i) => (
              <span key={m}>
                <i style={{ background: colors[i] }} />
                {m}
              </span>
            ))}
          </div>
          <div className="graph">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 8, right: 18, left: 1, bottom: 0 }}>
                <defs>
                  {colors.slice(0, 2).map((c, i) => (
                    <linearGradient key={i} id={'area' + i} x1="0" x2="0" y1="0" y2="1">
                      <stop stopColor={c} stopOpacity={i ? 0.15 : 0.19} />
                      <stop offset="1" stopColor={c} stopOpacity={0.01} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="#e5e7eb" />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={11}
                  minTickGap={12}
                  interval="equidistantPreserveStart"
                  tick={{ fill: '#848997', fontSize: 11.5 }}
                />
                <YAxis
                  width={35}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={9}
                  allowDecimals={false}
                  tick={{ fill: '#848997', fontSize: 11.5 }}
                />
                <Tooltip
                  cursor={{ stroke: '#aeb3c0', strokeDasharray: '4 4' }}
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #eee',
                    boxShadow: '0 4px 20px #3331',
                  }}
                />
                {['created', 'solved'].map((k, i) => (
                  <Area
                    key={k}
                    type="monotone"
                    dataKey={k}
                    stroke={colors[i]}
                    strokeWidth={2.6}
                    name={i ? 'Решено' : 'Создано'}
                    fill={'url(#area' + i + ')'}
                    dot={data.length <= 2}
                    activeDot={{ r: 5 }}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="panel breakdown">
          <div className="sectionHead">
            <h2>Обращения по статусам</h2>
          </div>
          {sum(counts) ? (
            <div className="distribution">
              <div className="ring">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={counts.map((value, i) => ({ name: statusLabels[i], value }))}
                      dataKey="value"
                      startAngle={90}
                      endAngle={-270}
                      innerRadius="74%"
                      outerRadius="99%"
                      paddingAngle={2}
                      cornerRadius={3}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {colors.map((color) => (
                        <Cell key={color} fill={color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="ringText">
                  <strong>{num(sum(counts))}</strong>Всего
                </div>
              </div>
              <div className="keys">
                {counts.map((n, i) => (
                  <Link key={i} to={'/tickets' + query + '&status=' + encodeURIComponent(statuses[i])}>
                    <i style={{ background: colors[i] }} />
                    {statusLabels[i]}
                    <b>{num(n)}</b>
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <Empty>Нет обращений за период</Empty>
          )}
        </section>
      </div>
      <section className="panel">
        <TicketsTable recent rows={recent} />
      </section>
    </>
  )
}
export default Dashboard
