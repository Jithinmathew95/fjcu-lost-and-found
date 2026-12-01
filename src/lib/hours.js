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

export function isOpenNow(hoursWeekly, date = new Date()) {
  const slots = Array.isArray(hoursWeekly) ? hoursWeekly : []
  const { day, minutes } = taipeiParts(date)
  return slots.some((slot) => {
    const days = slot.days || []
    return days.includes(day) && minutes >= toMinutes(slot.open) && minutes < toMinutes(slot.close)
  })
}

export function upcomingSlots(hoursWeekly, daysAhead = 7) {
  const slots = Array.isArray(hoursWeekly) ? hoursWeekly : []
  const results = []
  const startDay = taipeiDay()
  const cursor = new Date(`${startDay}T00:00:00+08:00`)
  for (let offset = 0; offset < daysAhead; offset += 1) {
    const dayDate = new Date(cursor.getTime() + offset * 86400000)
    const weekday = taipeiParts(dayDate).day
    const dateLabel = taipeiDay(dayDate)
    for (const slot of slots) {
      if (!(slot.days || []).includes(weekday)) continue
      let minute = toMinutes(slot.open)
      const end = toMinutes(slot.close)
      while (minute + 30 <= end) {
        const hour = String(Math.floor(minute / 60)).padStart(2, '0')
        const min = String(minute % 60).padStart(2, '0')
        const startsAt = new Date(`${dateLabel}T${hour}:${min}:00+08:00`)
        if (startsAt.getTime() > Date.now()) {
          results.push({ value: startsAt.toISOString(), label: `${dateLabel} ${hour}:${min}` })
        }
        minute += 30
      }
    }
  }
  return results
}
