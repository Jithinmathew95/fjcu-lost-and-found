import { isOpenAt, scheduleHours, taipeiDay, taipeiParts } from './hours'

const CLOSED_ON_HOLIDAY = new Set([
  'Life Guidance Section, Office of Student Affairs',
  'Life Guidance Section, School of Continuing Education',
  'Information Center, Network and Resource Management',
])

export function officeRules(name) {
  if (name === 'Military Training Office') return { militaryWeekendOnHoliday: true }
  if (CLOSED_ON_HOLIDAY.has(name)) return { closesOnHoliday: true }
  return {}
}

function weekendAllWeek(slots) {
  return (slots || [])
    .filter((slot) => (slot.days || []).some((day) => day === 0 || day === 6))
    .map((slot) => ({ ...slot, days: [0, 1, 2, 3, 4, 5, 6] }))
}

export function resolveOfficeSlots(name, baseSlots, { holiday, weekday }) {
  const rules = officeRules(name)
  if (rules.closesOnHoliday && holiday?.isHoliday) return []
  if (rules.militaryWeekendOnHoliday && holiday?.isHoliday && weekday >= 1 && weekday <= 5) {
    return weekendAllWeek(baseSlots)
  }
  return baseSlots
}

export function isOfficeOpen(office, date = new Date(), holidayOn) {
  const key = taipeiDay(date).replace(/-/g, '')
  const holiday = holidayOn?.(key) || null
  const weekday = taipeiParts(date).day
  const base = scheduleHours(office?.hours_weekly)
  const slots = resolveOfficeSlots(office?.name, base, { holiday, weekday })
  return isOpenAt(slots, date)
}

export function slotOptions(name) {
  return {
    resolveSlots(base, context) {
      return resolveOfficeSlots(name, base, context)
    },
  }
}
