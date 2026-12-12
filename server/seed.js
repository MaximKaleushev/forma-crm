import { subDays, startOfDay } from 'date-fns'
const names = [
  'Александр Волков',
  'Анна Смирнова',
  'Михаил Орлов',
  'Елена Кузнецова',
  'Дмитрий Соколов',
  'Ольга Морозова',
  'Иван Белов',
  'Мария Васильева',
]
const brands = [
  'Яндекс',
  'Сбер',
  'Ozon',
  'Альфа-Банк',
  'МТС',
  'Авито',
  'VK',
  'Самокат',
  'Ламода',
  'Точка',
  'МегаФон',
  'ВкусВилл',
]
const topics = [
  [
    'Не проходит оплата по карте',
    'При подтверждении платежа появляется ошибка. Просьба проверить статус операции и помочь с оплатой.',
  ],
  ['Настройка интеграции с API', 'Нужна помощь с подключением сервиса и настройкой обмена данными.'],
  [
    'Запрос закрывающих документов',
    'Пришлите, пожалуйста, акт и счёт за прошлый месяц в электронном виде.',
  ],
  [
    'Ошибка при входе в аккаунт',
    'После ввода пароля открывается пустая страница. Восстановление пароля не помогло.',
  ],
  ['Изменение тарифного плана', 'Хотим перейти на расширенный тариф со следующего месяца.'],
  ['Обновление реквизитов', 'Просим внести новые банковские реквизиты в договор.'],
  ['Не приходят уведомления', 'На почту перестали приходить сообщения о новых заказах.'],
  ['Доступ для сотрудника', 'Помогите выдать доступ новому сотруднику отдела продаж.'],
  ['Экспорт данных в Excel', 'Выгрузка за квартал содержит не все записи.'],
  ['Консультация по договору', 'Уточните, как продлить договор на следующий год.'],
  ['Синхронизация справочника', 'В справочнике появилась дублирующаяся запись.'],
  ['Возврат денежных средств', 'Сообщите, пожалуйста, сроки возврата средств на расчётный счёт.'],
]
const segments = ['VIP', 'Малый бизнес', 'Средний бизнес', 'Корпоративный']
const statuses = ['Новое', 'В работе', 'Ожидает', 'Решено']
const priorities = ['Высокий', 'Средний', 'Низкий']
export async function seed(db) {
  for (const [i, name] of names.entries())
    await db.query('INSERT INTO users (name,email,role,photo,phone) VALUES ($1,$2,$3,$4,$5)', [
      name,
      'user' + i + '@example.com',
      i === 0 ? 'Администратор' : i === 7 ? 'Наблюдатель' : 'Менеджер',
      [32, 44, 52, 68, 11, 25, 22, 12][i],
      '+7 900 000-01-0' + i,
    ])
  const now = new Date(),
    today = startOfDay(now)
  const daily = [52, 76, 62, 88, 102, 79, 64, 86, 74, 96, 116, 94, 83, 109]
  const solved = [24, 43, 33, 56, 71, 47, 38, 53, 43, 68, 79, 56, 51, 72]
  const signups = [9, 14, 10, 19, 12, 8, 11, 18, 16, 24, 15, 12, 17, 26]
  const clients = [],
    tickets = []
  let available = 0
  const prefixes = [
    'Вектор',
    'Горизонт',
    'Север',
    'Атлас',
    'Маяк',
    'Спектр',
    'Старт',
    'Линия',
    'Пик',
    'Орион',
    'Сфера',
    'Альянс',
    'Бриз',
    'Клевер',
    'Ритм',
    'Нова',
    'Лотос',
    'Арка',
    'Космос',
    'Базис',
    'Зенит',
    'Радуга',
    'Лидер',
    'Вершина',
    'Искра',
    'Сокол',
    'Акцент',
    'Регион',
    'Каскад',
    'Вега',
    'Пульс',
    'Остров',
    'Дельта',
    'Энергия',
    'Город',
    'Парус',
    'Кристалл',
    'Ключ',
    'Актив',
    'Свет',
    'Фокус',
    'Мир',
    'Сигма',
    'Меридиан',
    'Союз',
    'Платформа',
    'Ярмарка',
    'Луч',
    'Олимп',
    'Юг',
  ]
  const suffixes = [
    'Групп',
    'Трейд',
    'Сервис',
    'Про',
    'Плюс',
    'Логистика',
    'Медиа',
    'Строй',
    'Маркет',
    'Авто',
    'Тех',
    'Банк',
    'Мед',
    'Тур',
    'Финанс',
    'Софт',
    'Дизайн',
    'Принт',
    'Консалт',
    'Парк',
    'Девелопмент',
    'Дом',
    'Снаб',
    'Спорт',
    'Шоп',
    'Лайн',
    'Эксперт',
    'Мебель',
    'Фуд',
    'Лаб',
  ]
  for (let d = 59; d >= 0; d--) {
    const day = subDays(today, d),
      k = 13 - d
    const count = d < 14 ? daily[k] : 48 + ((d * 53) % 47)
    const done = d < 14 ? solved[k] : Math.round(count * 0.59)
    const newClients = d < 14 ? signups[k] : d === 59 ? 30 : 8 + ((d * 7) % 12)
    for (let j = 0; j < newClients; j++) {
      const i = available++
      clients.push([
        brands[i] || prefixes[i % 50] + ' ' + suffixes[Math.floor(i / 50)],
        names[i % 8],
        'info' + i + '@example.org',
        '+7 900 ' + String(1000000 + i).replace(/(\d{3})(\d{2})(\d{2})/, '$1-$2-$3'),
        segments[i % 4],
        day,
      ])
    }
    for (let j = 0; j < count; j++) {
      const n = count - j - 1,
        latest = !d && n < 8,
        i = tickets.length
      const status = latest
        ? [0, 1, 3, 2, 1, 0, 3, 3][n]
        : j < done - (d === 0 ? 3 : 0)
          ? 3
          : (j - done) % 7 < 2
            ? 0
            : (j - done) % 7 < 6
              ? 1
              : 2
      const topic = topics[latest ? n : (i * 7 + d) % topics.length]
      const time = new Date(
        +day + Math.floor(((d ? 86000000 : Math.max(0, +now - +day - 120000)) * (j + 1)) / count),
      )
      tickets.push([
        ...topic,
        latest ? n + 1 : 1 + ((i * 31) % available),
        latest ? (n % 6) + 2 : 2 + (i % 6),
        statuses[status],
        priorities[latest ? [0, 1, 2, 0, 1, 2, 0, 1][n] : i % 3],
        time,
      ])
    }
  }
  async function batch(table, cols, rows) {
    const params = rows.flat()
    const values = rows.map(
      (row, i) => '(' + row.map((_, j) => '$' + (i * row.length + j + 1)).join(',') + ')',
    )
    await db.query('INSERT INTO ' + table + ' (' + cols + ') VALUES ' + values.join(','), params)
  }
  await batch('clients', 'name,contact,email,phone,segment,created', clients)
  await batch('tickets', 'title,description,client,assignee,status,priority,created', tickets)
  await db.query(`INSERT INTO events(ticket,actor,kind,body,created)
 SELECT id,assignee,'created','Обращение создано',created FROM tickets ORDER BY id;
 INSERT INTO events(ticket,actor,kind,body,created)
 SELECT id,assignee,'status','Статус изменён с «Новое» на «'||status||'»',least(now(),created+interval '1 minute') FROM tickets WHERE status!='Новое' ORDER BY id;
 INSERT INTO reads SELECT u.id,e.id FROM users u CROSS JOIN events e WHERE e.id NOT IN (SELECT id FROM events ORDER BY created DESC,id DESC LIMIT 3);`)
}
