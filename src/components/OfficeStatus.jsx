import { useI18n } from '../i18n'
import { useHolidays } from '../holidayContext'
import { isOpenNow } from '../lib/hours'
import { formatHolidayWhen } from '../lib/holidays'
import { isOfficeOpen, officeRules } from '../lib/officeHours'

export function HoursBadge({ office }) {
  const { t } = useI18n()
  const holidays = useHolidays()
  if (holidays.status === 'loading') return <span className="pill pill-checking">{t('checkingHours')}</span>
  const open = holidays.status === 'ok'
    ? isOfficeOpen(office, new Date(), holidays.holidayOn)
    : isOpenNow(office?.hours_weekly)
  return <span className={open ? 'pill pill-open' : 'pill pill-returned'}>{open ? t('openNow') : t('closed')}</span>
}

export function NextDayOff({ office }) {
  const { t, lang } = useI18n()
  const holidays = useHolidays()
  if (!officeRules(office?.name).closesOnHoliday) return null
  if (holidays.status !== 'ok') return null
  const entry = holidays.nextNamed(lang)
  if (!entry) return null
  return <p className="next-off">{t('nextDayOff').replace('{when}', formatHolidayWhen(entry, lang))}</p>
}

export function NextPublicHoliday() {
  const { t, lang } = useI18n()
  const holidays = useHolidays()
  if (holidays.status !== 'ok') return null
  const entry = holidays.nextNamed(lang)
  if (!entry) return null
  return <p className="next-off">{t('nextPublicHoliday').replace('{when}', formatHolidayWhen(entry, lang))}</p>
}

export function HolidayFallback() {
  const { t } = useI18n()
  const holidays = useHolidays()
  if (holidays.status !== 'error') return null
  return (
    <p className="hours-fallback">
      {t('holidayUnavailable')}{' '}
      <button className="text-link" type="button" onClick={() => holidays.refresh()}>{t('retry')}</button>
    </p>
  )
}
