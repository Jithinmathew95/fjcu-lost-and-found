const DAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }

export function taipeiParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Taipei',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const get = (type) => parts.find((part) => part.type === type)?.value
  const hour = Number(get('hour'))
  const minute = Number(get('minute'))
  return {
    day: DAY_INDEX[get('weekday')] ?? 0,
    minutes: hour * 60 + minute,
  }
}

export function taipeiDay(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function toMinutes(value) {
  const [hour, minute] = String(value).split(':').map(Number)
  return hour * 60 + minute
}

// A close time at or before the open time runs past midnight, such as 16:30–08:00.
function coversMinute(open, close, minutes) {
  if (close > open) return minutes >= open && minutes < close
  if (close < open) return minutes >= open || minutes < close
  return false
}

// The first published schedule stopped at 22:00. Treat that exact list as
// 16:30–08:00 on weekdays and all day on weekends, until Lists saves a new one.
const SEEDED_AFTER_HOURS = [
  { days: [1, 2, 3, 4, 5], open: '16:30', close: '22:00' },
  { days: [0, 6], open: '08:00', close: '22:00' },
]
const AFTER_HOURS = [
  { days: [1, 2, 3, 4, 5], open: '16:30', close: '08:00' },
  { days: [0, 6], open: '00:00', close: '24:00' },
]

function sameSchedule(left, right) {
  if (!Array.isArray(left) || left.length !== right.length) return false
  return left.every((slot, index) => {
    const other = right[index]
    return slot?.open === other.open && slot?.close === other.close && JSON.stringify(slot?.days) === JSON.stringify(other.days)
  })
}

export function scheduleHours(hoursWeekly) {
  return sameSchedule(hoursWeekly, SEEDED_AFTER_HOURS) ? AFTER_HOURS : hoursWeekly
}

export function isOpenAt(slots, date = new Date()) {
  const list = Array.isArray(slots) ? slots : []
  const { day, minutes } = taipeiParts(date)
  return list.some((slot) => (slot.days || []).includes(day) && coversMinute(toMinutes(slot.open), toMinutes(slot.close), minutes))
}

export function isOpenNow(hoursWeekly, date = new Date()) {
  return isOpenAt(scheduleHours(hoursWeekly), date)
}

export function upcomingSlots(hoursWeekly, daysAhead = 7, options = {}) {
  const holidayOn = options.holidayOn || (() => null)
  const resolveSlots = options.resolveSlots || ((base) => base)
  const labelHoliday = options.labelHoliday || ((entry) => entry.description || '')
  const stored = Array.isArray(hoursWeekly) ? hoursWeekly : []
  const base = scheduleHours(hoursWeekly)
  const results = []
  const startDay = taipeiDay()
  const cursor = new Date(`${startDay}T00:00:00+08:00`)
  for (let offset = 0; offset < daysAhead; offset += 1) {
    const dayDate = new Date(cursor.getTime() + offset * 86400000)
    const weekday = taipeiParts(dayDate).day
    const dateLabel = taipeiDay(dayDate)
    const key = dateLabel.replace(/-/g, '')
    const holiday = holidayOn(key)
    const slots = resolveSlots(base, { date: dayDate, weekday, holiday, key }) || []
    const weeklyHas = base.some((slot) => (slot.days || []).includes(weekday))
    if (!slots.length) {
      if (holiday?.description && weeklyHas) {
        results.push({
          value: `closed:${key}`,
          label: labelHoliday(holiday),
          closed: true,
          holidayName: holiday.description,
        })
      }
      continue
    }
    for (const slot of slots) {
      if (!(slot.days || []).includes(weekday)) continue
      const open = toMinutes(slot.open)
      const close = toMinutes(slot.close)
      const ranges = close > open ? [[open, close]] : close < open ? [[open, 24 * 60], [0, close]] : []
      for (const [start, end] of ranges) {
        let minute = start
        while (minute + 30 <= end) {
          const hour = String(Math.floor(minute / 60)).padStart(2, '0')
          const min = String(minute % 60).padStart(2, '0')
          const startsAt = new Date(`${dateLabel}T${hour}:${min}:00+08:00`)
          if (startsAt.getTime() > Date.now() && isOpenAt(stored, startsAt)) {
            results.push({ value: startsAt.toISOString(), label: `${dateLabel} ${hour}:${min}` })
          }
          minute += 30
        }
      }
    }
  }
  return results
}
