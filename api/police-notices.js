import { parse } from 'csv-parse/sync'

export const SOURCE_URL = 'https://opdadm.moi.gov.tw/api/v1/no-auth/resource/api/dataset/E1060AE4-ACCE-4960-9EDC-EF52681B9570/resource/9194412E-DD84-4C74-9252-193238CEE437/download'
const SOURCE_NAME = 'National Police Agency open data'
const BRANCH = '新莊分局'
const CACHE_MS = 6 * 60 * 60 * 1000

let memory = null

function clean(value) {
  return String(value || '').replace(/^\uFEFF/, '').trim()
}

const MONTH_DAYS = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

function daysInMonth(year, month) {
  if (month !== 2) return MONTH_DAYS[month]
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  return leap ? 29 : 28
}

function noticeYearLimit() {
  const year = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric' }).format(new Date()))
  return year + 1
}

export function parseFoundAt(raw, maxYear = noticeYearLimit()) {
  const digits = clean(raw).replace(/\D/g, '')
  if (digits.length !== 12) return null
  const year = digits.slice(0, 4)
  const month = digits.slice(4, 6)
  const day = digits.slice(6, 8)
  const hour = digits.slice(8, 10)
  const minute = digits.slice(10, 12)
  const yearNum = Number(year)
  const monthNum = Number(month)
  const dayNum = Number(day)
  const hourNum = Number(hour)
  const minuteNum = Number(minute)
  // A few rows use a year like 2102. That is not when the file was updated.
  if (yearNum < 2010 || yearNum > maxYear) return null
  if (monthNum < 1 || monthNum > 12 || hourNum > 23 || minuteNum > 59) return null
  if (dayNum < 1 || dayNum > daysInMonth(yearNum, monthNum)) return null
  return `${year}-${month}-${day}T${hour}:${minute}:00+08:00`
}

export function buildPolicePayload(csvText, fetchedAt) {
  const text = String(csvText || '').replace(/^\uFEFF/, '')
  const records = parse(text, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    relax_quotes: true,
    relax_column_count: true,
  })
  const notices = []
  let fileUpdatedAt = null
  const maxYear = noticeYearLimit()
  for (const row of records) {
    const receipt = clean(row.OP_AC_RCNO)
    const dateRaw = clean(row.OP_PU_DATE)
    if (receipt === '收據編號' || dateRaw.includes('拾得')) continue
    const foundAt = parseFoundAt(dateRaw, maxYear)
    if (foundAt && (!fileUpdatedAt || foundAt > fileUpdatedAt)) fileUpdatedAt = foundAt
    const units = [row.OP_AC_UNIT_NM1, row.OP_AC_UNIT_NM2, row.OP_AC_UNIT_NM3].map(clean)
    if (!foundAt || !units.some((unit) => unit.includes(BRANCH))) continue
    notices.push({
      receipt,
      station: clean(row.OP_AC_UNIT_NM3),
      foundAt,
      place: clean(row.OP_PU_PLACE),
      text: clean(row.OP_AN_CONTENT),
    })
  }
  notices.sort((left, right) => right.foundAt.localeCompare(left.foundAt) || right.receipt.localeCompare(left.receipt))
  return {
    source: SOURCE_NAME,
    sourceUrl: SOURCE_URL,
    fileUpdatedAt,
    newestNoticeAt: notices[0]?.foundAt || null,
    fetchedAt,
    count: notices.length,
    notices,
  }
}

async function loadPayload() {
  if (memory && Date.now() - memory.storedAt < CACHE_MS) return memory.payload
  const fetchedAt = new Date().toISOString()
  const response = await fetch(SOURCE_URL, { signal: AbortSignal.timeout(50000) })
  if (!response.ok) throw new Error(`Police file download failed: HTTP ${response.status}`)
  const payload = buildPolicePayload(await response.text(), fetchedAt)
  memory = { storedAt: Date.now(), payload }
  return payload
}

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'Method not allowed.' }))
    return
  }
  try {
    const payload = await loadPayload()
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=43200')
    res.end(JSON.stringify(payload))
  } catch (error) {
    const detail = error?.message || 'download failed'
    console.error('police-notices', detail)
    res.statusCode = 502
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.end(JSON.stringify({ error: `Police notices are unavailable right now. ${detail}`.slice(0, 220) }))
  }
}
