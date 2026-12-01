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

export function localizedName(row, lang) {
  if (!row) return ''
  if (lang === 'zh' && row.name_zh) return row.name_zh
  return row.name || ''
}

export const ITEM_FIELDS = `
  id, kind, title, happened_on, photo_path, status, posted_by, created_at,
  latitude, longitude, archived_at, returned_at,
  category_id, place_id, drop_off_id,
  categories (id, name, name_zh, slug),
  places (id, name, name_zh, latitude, longitude),
  drop_off_points (id, name, name_zh, building, room, hours, hours_weekly, phone, note)
`

export const PAGE_SIZE = 12
