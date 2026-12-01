export function todayInputValue() {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

export function formatWhen(isoDate) {
  if (!isoDate) return ''
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(date)
  target.setHours(0, 0, 0, 0)
  const diff = Math.round((today - target) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function formatSent(isoTimestamp) {
  if (!isoTimestamp) return ''
  const date = new Date(isoTimestamp)
  const today = new Date()
  const sameDay = date.toDateString() === today.toDateString()
  if (sameDay) return 'Claim sent today'
  return `Claim sent ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
}

export const ITEM_FIELDS = `
  id, kind, title, happened_on, photo_path, status, posted_by,
  category_id, place_id, drop_off_id,
  categories (id, name, slug),
  places (id, name),
  drop_off_points (id, name, building, room, hours, phone, note)
`
