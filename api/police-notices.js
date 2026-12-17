import { parse } from 'csv-parse/sync'

export const SOURCE_URL = 'https://opdadm.moi.gov.tw/api/v1/no-auth/resource/api/dataset/E1060AE4-ACCE-4960-9EDC-EF52681B9570/resource/9194412E-DD84-4C74-9252-193238CEE437/download'
const SOURCE_NAME = 'National Police Agency open data'
const BRANCH = '新莊分局'
const CACHE_MS = 6 * 60 * 60 * 1000

let memory = null

function clean(value) {
  return String(value || '').replace(/^\uFEFF/, '').trim()
}

export function parseFoundAt(raw) {
  const digits = clean(raw).replace(/\D/g, '')
  const match = digits.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/)
  if (!match) return null
  const [, year, month, day, hour, minute] = match
  const monthNum = Number(month)
  const dayNum = Number(day)
  const hourNum = Number(hour)
  const minuteNum = Number(minute)
  const yearNum = Number(year)
  const taipeiYear = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric' }).format(new Date()))
  // A few rows use a year like 2102. That is not when the file was updated.
  if (yearNum < 2010 || yearNum > taipeiYear + 1) return null
  if (monthNum < 1 || monthNum > 12 || dayNum < 1 || dayNum > 31 || hourNum > 23 || minuteNum > 59) return null
  const iso = `${year}-${month}-${day}T${hour}:${minute}:00+08:00`
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const get = (type) => parts.find((part) => part.type === type)?.value
  if (get('year') !== year || get('month') !== month || get('day') !== day) return null
  if (get('hour') !== hour || get('minute') !== minute) return null
  return iso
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
  for (const row of records) {
    const receipt = clean(row.OP_AC_RCNO)
    const dateRaw = clean(row.OP_PU_DATE)
    if (receipt === '收據編號' || dateRaw.includes('拾得')) continue
    const foundAt = parseFoundAt(dateRaw)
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
