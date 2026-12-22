export function todayInputValue() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

export function formatWhen(isoDate, lang = 'en') {
  if (!isoDate) return ''
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(date)
  target.setHours(0, 0, 0, 0)
  const diff = Math.round((today - target) / 86400000)
  if (lang === 'zh') {
    if (diff === 0) return '今天'
    if (diff === 1) return '昨天'
    return `${month}月${day}日`
  }
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function formatFullDate(iso, lang = 'en') {
  if (!iso) return ''
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number)
  if (lang === 'zh') return `${year}年${month}月${day}日`
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
}

export function formatTaipeiDate(iso, lang = 'en') {
  if (!iso) return ''
  return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-TW' : 'en-GB', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: lang === 'zh' ? 'numeric' : 'long',
    day: 'numeric',
  }).format(new Date(iso))
}

export function localizedName(row, lang) {
  if (!row) return ''
  if (lang === 'zh' && row.name_zh) return row.name_zh
  return row.name || ''
}

function pointOf(item) {
  if (item?.latitude != null && item?.longitude != null) return { lat: Number(item.latitude), lng: Number(item.longitude) }
  if (!item?.places || item.places.name === 'Other') return null
  if (item.places.latitude == null || item.places.longitude == null) return null
  return { lat: Number(item.places.latitude), lng: Number(item.places.longitude) }
}

function distanceMeters(a, b) {
  const radius = 6371000
  const rad = (degrees) => degrees * Math.PI / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * radius * Math.asin(Math.min(1, Math.sqrt(h))))
}

export function matchReason(item, other, t) {
  const from = pointOf(item)
  const to = pointOf(other)
  let distance = t('placeNotExact')
  if (from && to) {
    const meters = distanceMeters(from, to)
    distance = meters >= 1000
      ? t('kmAway').replace('{n}', (meters / 1000).toFixed(meters >= 10000 ? 0 : 1))
      : t('metersAway').replace('{n}', String(meters))
  } else if (item.place_id && item.place_id === other.place_id) {
    distance = t('samePlace')
  }
  const fromDate = Date.parse(item.happened_on)
  const toDate = Date.parse(other.happened_on)
  const days = Number.isNaN(fromDate) || Number.isNaN(toDate) ? 0 : Math.abs(Math.round((fromDate - toDate) / 86400000))
  const when = days === 0 ? t('sameDay') : days === 1 ? t('dayApart') : t('daysApart').replace('{n}', String(days))
  return `${t('sameCategory')} · ${distance} · ${when}`
}

export function closeReasonLabel(reason, t) {
  if (reason === 'found_it') return t('foundIt')
  if (reason === 'no_longer_needed') return t('noLongerNeeded')
  return ''
}

export const ITEM_FIELDS = `
  id, kind, title, happened_on, photo_path, status, posted_by, created_at,
  latitude, longitude, archived_at, returned_at, close_reason, is_demo,
  category_id, place_id, drop_off_id,
  categories (id, name, name_zh, slug),
  places (id, name, name_zh, latitude, longitude),
  drop_off_points (id, name, name_zh, building, room, hours, hours_weekly, phone, note)
`

export const PAGE_SIZE = 12
