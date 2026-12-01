import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { localizedName } from '../lib/format'
import { isOpenNow } from '../lib/hours'
import { localizedBuilding, localizedHours, localizedNote } from '../lib/campusText'
import PageBand from '../components/PageBand'
import { SkeletonCards } from '../components/Skeleton'
import { usePageTitle } from '../lib/usePageTitle'

export default function Offices() {
  const { t, lang } = useI18n()
  usePageTitle(t('offices'))
  const [offices, setOffices] = useState([])
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!supabase) return
    supabase.from('drop_off_points').select('id, name, name_zh, building, room, hours, hours_weekly, phone, note').order('sort_order').then(({ data }) => {
      setOffices(data || [])
      setReady(true)
    })
  }, [])

  return (
    <>
      <PageBand title={t('officesTitle')} intro={t('officesIntro')} />
      <div className="wrap section">
        {!ready && <SkeletonCards count={4} className="office-list" />}
        <div className="office-list">
          {offices.map((office) => (
            <article className="office-card" key={office.id}>
              <span className={isOpenNow(office.hours_weekly) ? 'pill pill-open' : 'pill pill-returned'}>
                {isOpenNow(office.hours_weekly) ? t('openNow') : t('closed')}
              </span>
              <h3>{localizedName(office, lang)}</h3>
              <p>{localizedBuilding(office.building, lang)} · {office.room}</p>
              <p>{localizedHours(office.hours, lang)}</p>
              <p>{office.phone}</p>
              {office.note && <p className="muted">{localizedNote(office.note, lang)}</p>}
              <p><Link to={`/report?kind=found&office=${office.id}`}>{t('report')}</Link></p>
            </article>
          ))}
        </div>
      </div>
    </>
  )
}
