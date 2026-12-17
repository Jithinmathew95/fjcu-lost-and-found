import { isOpenAt, scheduleHours, taipeiDay } from './hours'

const CLOSED_ON_HOLIDAY = new Set([
  'Life Guidance Section, Office of Student Affairs',
  'Life Guidance Section, School of Continuing Education',
  'Information Center, Network and Resource Management',
])

export function officeRules(name) {
  if (CLOSED_ON_HOLIDAY.has(name)) return { closesOnHoliday: true }
  return {}
}

export function resolveOfficeSlots(name, baseSlots, { holiday }) {
  if (officeRules(name).closesOnHoliday && holiday?.isHoliday) return []
  return baseSlots
}

export function isOfficeOpen(office, date = new Date(), holidayOn) {
  const key = taipeiDay(date).replace(/-/g, '')
  const holiday = holidayOn?.(key) || null
  const base = scheduleHours(office?.hours_weekly)
  const slots = resolveOfficeSlots(office?.name, base, { holiday })
  return isOpenAt(slots, date)
}

export function slotOptions(name) {
  return {
    resolveSlots(base, context) {
      return resolveOfficeSlots(name, base, context)
    },
  }
}
