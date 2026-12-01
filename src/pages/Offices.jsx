import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { localizedName } from '../lib/format'
import { isOpenNow } from '../lib/hours'

export default function Offices() {
  const { t, lang } = useI18n()
  const [offices, setOffices] = useState([])

  useEffect(() => {
    if (!supabase) return
    supabase.from('drop_off_points').select('id, name, name_zh, building, room, hours, hours_weekly, phone, note').order('sort_order').then(({ data }) => setOffices(data || []))
  }, [])

  return (
    <div className="wrap section">
      <p className="kicker">{t('officesLabel')}</p>
      <h1>{t('officesTitle')}</h1>
      <div className="office-list">
        {offices.map((office) => (
          <article className="office-card" key={office.id}>
            <span className={isOpenNow(office.hours_weekly) ? 'pill pill-open' : 'pill pill-returned'}>
              {isOpenNow(office.hours_weekly) ? t('openNow') : t('closed')}
            </span>
            <h3>{localizedName(office, lang)}</h3>
            <p>{office.building} · {office.room}</p>
            <p>{office.hours}</p>
            <p>{office.phone}</p>
            {office.note && <p className="muted">{office.note}</p>}
            <p><Link to={`/report?kind=found&office=${office.id}`}>{t('report')}</Link></p>
          </article>
        ))}
      </div>
    </div>
  )
}
