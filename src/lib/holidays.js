import { taipeiDay } from './hours'

const KEY = 'fjcu-holiday-calendar'
const MAX_AGE = 24 * 60 * 60 * 1000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function calendarUrls(year) {
  return {
    en: `https://cdn.jsdelivr.net/gh/imsyuan/taiwan-holidays/data/${year}/calendar-en.json`,
    zh: `https://cdn.jsdelivr.net/gh/imsyuan/taiwan-holidays/data/${year}.json`,
  }
}

export function taipeiYear(date = new Date()) {
  return Number(taipeiDay(date).slice(0, 4))
}

function readCache() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed?.fetchedAt || !parsed.years) return null
    return parsed
  } catch {
    return null
  }
}

function writeCache(calendar) {
  try {
    localStorage.setItem(KEY, JSON.stringify(calendar))
  } catch {
    /* private mode or a full store still leaves the in-memory copy */
  }
}

function fresh(calendar) {
  if (!calendar?.fetchedAt) return false
  const fetched = Date.parse(calendar.fetchedAt)
  return Number.isFinite(fetched) && Date.now() - fetched < MAX_AGE
}

function compact(rows) {
  if (!Array.isArray(rows)) throw new Error('Holiday calendar was not a list')
  return rows.map((row) => ({
    date: String(row.date || ''),
    week: String(row.week || ''),
    isHoliday: Boolean(row.isHoliday),
    description: String(row.description || ''),
  }))
}

async function fetchRows(url, year, optional) {
  const response = await fetch(url)
  if (response.status === 404 && optional) return null
  if (!response.ok) throw new Error(`Holiday calendar ${year} failed: HTTP ${response.status}`)
  return compact(await response.json())
}

export function readFreshCalendar() {
  const cached = readCache()
  return fresh(cached) ? cached : null
}

export async function loadHolidayCalendar({ force = false } = {}) {
  if (!force) {
    const cached = readFreshCalendar()
    if (cached) return cached
  }
  const year = taipeiYear()
  const years = [year, year + 1]
  const calendar = { fetchedAt: new Date().toISOString(), years: {} }
  await Promise.all(years.map(async (value, index) => {
    const urls = calendarUrls(value)
    const [en, zh] = await Promise.all([
      fetchRows(urls.en, value, index > 0),
      fetchRows(urls.zh, value, index > 0),
    ])
    if (!en || !zh) return
    calendar.years[value] = { en, zh }
  }))
  if (!calendar.years[year]) throw new Error('Holiday calendar for this year is unavailable')
  writeCache(calendar)
  return calendar
}

export function indexCalendar(calendar, lang) {
  const map = new Map()
  for (const year of Object.values(calendar?.years || {})) {
    for (const row of year[lang] || []) {
      if (row.date) map.set(row.date, row)
    }
  }
  return map
}

export function formatHolidayWhen(entry, lang) {
  if (!entry?.date) return ''
  const month = Number(entry.date.slice(4, 6))
  const day = Number(entry.date.slice(6, 8))
  if (lang === 'zh') return `週${entry.week} ${month}月${day}日 · ${entry.description}`
  return `${entry.week} ${day} ${MONTHS[month - 1]} · ${entry.description}`
}
