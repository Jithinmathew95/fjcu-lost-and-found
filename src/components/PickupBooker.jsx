import { useState } from 'react'
import { HolidayFallback } from './OfficeStatus'
import { useAuth } from '../auth'
import { useHolidays } from '../holidayContext'
import { useI18n } from '../i18n'
import { formatHolidayWhen } from '../lib/holidays'
import { upcomingSlots } from '../lib/hours'
import { localizedName } from '../lib/format'
import { slotOptions } from '../lib/officeHours'
import { supabase } from '../lib/supabase'

function formatPickup(iso, lang) {
  return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-TW' : 'en-GB', {
    timeZone: 'Asia/Taipei',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))
}

export default function PickupBooker({ claim, booking, onSaved }) {
  const auth = useAuth()
  const holidays = useHolidays()
  const { t, lang } = useI18n()
  const [slot, setSlot] = useState('')
  const [changing, setChanging] = useState(false)
  const [error, setError] = useState('')
  if (!claim?.items) return null
  const office = claim.items.drop_off_points
  const options = office && holidays.status !== 'loading'
    ? upcomingSlots(office.hours_weekly, 7, {
      ...slotOptions(office.name),
      holidayOn: holidays.status === 'ok' ? holidays.holidayOn : () => null,
      labelHoliday: (entry) => formatHolidayWhen(holidays.entry(entry.date, lang) || entry, lang),
    })
    : []
  const picked = options.find((option) => option.value === slot)

  async function save() {
    setError('')
    if (!slot || slot.startsWith('closed:') || picked?.closed) return
    const payload = {
      claim_id: claim.id,
      item_id: claim.items.id,
      office_id: claim.items.drop_off_id,
      user_id: auth.session.user.id,
      starts_at: slot,
    }
    const result = booking
      ? await supabase.from('pickup_bookings').update({ starts_at: slot }).eq('id', booking.id)
      : await supabase.from('pickup_bookings').insert(payload)
    if (result.error) {
      setError(result.error.message)
      return
    }
    setChanging(false)
    setSlot('')
    onSaved?.()
  }

  if (booking && !changing) {
    return (
      <div className="pickup-booked">
        <p>{t('bookedAtOffice').replace('{time}', formatPickup(booking.starts_at, lang)).replace('{office}', localizedName(office, lang))}</p>
        <button className="ghost" type="button" onClick={() => setChanging(true)}>{t('changeBooking')}</button>
      </div>
    )
  }

  return (
    <div className="stack pickup-form">
      {holidays.status === 'loading' ? <p>{t('checkingHours')}</p> : (
        <label className="field">
          <span>{t('bookPickup')}</span>
          <select value={slot} onChange={(event) => setSlot(event.target.value)}>
            <option value="">{t('chooseTime')}</option>
            {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      )}
      <HolidayFallback />
      {holidays.status !== 'loading' && options.length === 0 && <p className="empty">{t('noSlots')}</p>}
      {picked?.closed && <p className="warn-note">{t('closedOnHoliday').replace('{name}', picked.holidayName)}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="claim-actions">
        <button className="btn" type="button" disabled={!slot || picked?.closed} onClick={save}>{booking ? t('saveBooking') : t('bookButton')}</button>
        {booking && <button className="ghost" type="button" onClick={() => { setChanging(false); setSlot('') }}>{t('cancel')}</button>}
      </div>
    </div>
  )
}
