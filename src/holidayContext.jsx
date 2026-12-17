import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { taipeiDay } from './lib/hours'
import { indexCalendar, loadHolidayCalendar, readFreshCalendar } from './lib/holidays'

const HolidayContext = createContext(null)

function namedFrom(index) {
  const today = taipeiDay().replace(/-/g, '')
  return [...index.values()]
    .filter((row) => row.isHoliday && row.description && row.date >= today)
    .sort((left, right) => left.date.localeCompare(right.date))
}

export function HolidayProvider({ children }) {
  const [state, setState] = useState(() => {
    const cached = readFreshCalendar()
    return cached
      ? { status: 'ok', calendar: cached, error: '' }
      : { status: 'loading', calendar: null, error: '' }
  })

  const load = useCallback(async (force) => {
    if (force || !readFreshCalendar()) setState((current) => ({ ...current, status: 'loading', error: '' }))
    try {
      const calendar = await loadHolidayCalendar({ force })
      setState({ status: 'ok', calendar, error: '' })
    } catch (error) {
      setState({ status: 'error', calendar: null, error: error?.message || 'Holiday calendar unavailable' })
    }
  }, [])

  useEffect(() => {
    load(false)
  }, [load])

  const indexes = useMemo(() => ({
    en: indexCalendar(state.calendar, 'en'),
    zh: indexCalendar(state.calendar, 'zh'),
  }), [state.calendar])

  const value = useMemo(() => ({
    status: state.status,
    error: state.error,
    fetchedAt: state.calendar?.fetchedAt || '',
    holidayOn(key) {
      return indexes.en.get(key) || null
    },
    entry(key, lang) {
      return indexes[lang === 'zh' ? 'zh' : 'en'].get(key) || indexes.en.get(key) || null
    },
    nextNamed(lang) {
      const index = indexes[lang === 'zh' ? 'zh' : 'en']
      return namedFrom(index)[0] || null
    },
    refresh() {
      return load(true)
    },
  }), [indexes, load, state.calendar, state.error, state.status])

  return <HolidayContext.Provider value={value}>{children}</HolidayContext.Provider>
}

export function useHolidays() {
  const value = useContext(HolidayContext)
  if (!value) throw new Error('useHolidays must be used inside HolidayProvider')
  return value
}
