const HOURS = {
  'Mon–Fri 08:00–12:00 and 13:00–16:30, except national holidays': '週一至週五 08:00–12:00、13:00–16:30（國定假日除外）',
  'Mon–Fri 15:00–22:00, except national holidays': '週一至週五 15:00–22:00（國定假日除外）',
  'Weekdays from 16:30 to 08:00 the next morning; weekends all day': '週一至週五 16:30 至隔天 08:00；週末全天',
  'Working days 08:00–12:00 and 13:00–16:30': '上班日 08:00–12:00、13:00–16:30',
}

const BUILDINGS = [
  ['Yesheng Building', '野聲樓'],
  ['Shengyan Building', '聖言樓'],
  ['School of Continuing Education', '進修部'],
]

const NOTES = {
  'Computer-classroom items only. During term, non-valuables may be left in open labs ES400, LE404, and SF340-1.':
    '僅限電腦教室物品。學期中，非貴重物品可放在開放實驗室 ES400、LE404、SF340-1。',
}

const AFTER_HOURS_TEXT = 'Weekdays from 16:30 to 08:00 the next morning; weekends all day'
const AFTER_HOURS_ALIASES = new Set([
  'Weekends, national holidays, and after office hours',
  'Weekdays 16:30–08:00, and all day on weekends',
  AFTER_HOURS_TEXT,
])

export function localizedHours(hours, lang) {
  const text = AFTER_HOURS_ALIASES.has(hours) ? AFTER_HOURS_TEXT : hours
  if (lang !== 'zh' || !text) return text || ''
  return HOURS[text] || text
}

export function localizedBuilding(building, lang) {
  if (!building) return ''
  const match = BUILDINGS.find(([english]) => building.includes(english))
  if (!match) return building
  return lang === 'zh' ? match[1] : match[0]
}

export function localizedNote(note, lang) {
  if (lang !== 'zh' || !note) return note || ''
  return NOTES[note] || note
}
