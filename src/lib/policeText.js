import { taipeiDay } from './hours'

const CASH = /新[臺台]幣[^，,、。;；]*/g
const CASH_WORDS = /現金|紙幣|紙鈔|硬幣|銅板|外幣|美金|美元|日[幣圓]|歐元|港幣|人民幣|[百佰伍仟千]元鈔|元鈔|若干元/g

export const POLICE_FILTERS = [
  { id: 'wallet', en: 'Wallet', zh: '皮夾、錢包', terms: ['皮夾', '錢包'] },
  { id: 'phone', en: 'Phone', zh: '手機', terms: ['手機'] },
  { id: 'cards', en: 'Cards and ID', zh: '卡、證', terms: ['卡', '證'] },
  { id: 'keys', en: 'Keys', zh: '鑰匙', terms: ['鑰匙'] },
  { id: 'bag', en: 'Bag', zh: '包', terms: ['包'] },
  { id: 'campus', en: 'On campus', zh: '輔仁', terms: ['輔仁', '中正路510號'], scope: 'notice' },
]

export function noticeItemText(text) {
  const source = String(text || '')
  const cut = source.search(/請失主/)
  return (cut === -1 ? source : source.slice(0, cut)).replace(/\s+/g, ' ').trim()
}

export function displayNoticeText(text) {
  return noticeItemText(text)
    .replace(/^拾得人拾獲\s*[:：]\s*/, '')
    .replace(/[，,]+$/g, '')
    .trim()
}

export function shortStation(station, precinctLabel) {
  const full = String(station || '').trim()
  const mark = '新莊分局'
  const at = full.indexOf(mark)
  const local = at === -1 ? full : full.slice(at + mark.length).trim()
  if (!local) return precinctLabel
  if (at === -1) return full
  return `${precinctLabel} · ${local}`
}

export function isCashOnly(text) {
  const items = displayNoticeText(text)
  if (!/幣|鈔|現金|元/.test(items)) return false
  const rest = items
    .replace(CASH, '')
    .replace(CASH_WORDS, '')
    .replace(/若干/g, '')
    .replace(/[0-9０-９.,，、。；;：:\s顆張枚個份元]/g, '')
  return rest.length === 0
}

export function matchesFilter(notice, filter) {
  const source = filter.scope === 'notice'
    ? [notice.place, notice.text].join(' ')
    : noticeItemText(notice.text)
  return filter.terms.some((term) => source.includes(term))
}

export function noticeAgeDays(iso, today = new Date()) {
  if (!iso) return null
  const newest = taipeiDay(new Date(iso))
  const current = taipeiDay(today)
  return Math.round((Date.parse(`${current}T00:00:00+08:00`) - Date.parse(`${newest}T00:00:00+08:00`)) / 86400000)
}

export function taipeiStamp(iso, lang) {
  if (!iso) return ''
  return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-TW' : 'en-GB', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))
}
