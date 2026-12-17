import { useEffect, useState } from 'react'
import MiniMap from '../components/MiniMap'
import PageBand from '../components/PageBand'
import { HolidayFallback, HoursBadge, NextDayOff } from '../components/OfficeStatus'
import { useI18n } from '../i18n'
import { usePageTitle } from '../lib/usePageTitle'
import { supabase } from '../lib/supabase'
import { localizedName } from '../lib/format'
import { localizedBuilding, localizedHours } from '../lib/campusText'

const COLORS = { open: '#1A9B8A', claimed: '#C4622D', returned: '#8d8a85' }

export default function CampusMap() {
  const { t, lang } = useI18n()
  usePageTitle(t('map'))
  const [markers, setMarkers] = useState([])
  const [offices, setOffices] = useState([])

  useEffect(() => {
    if (!supabase) return undefined
    let active = true
    async function load() {
      const { data } = await supabase.from('items').select('id, title, status, latitude, longitude, places (name, latitude, longitude)').eq('kind', 'found').eq('status', 'open')
      if (!active) return
      setMarkers((data || []).flatMap((item) => {
        const lat = item.latitude || (item.places?.name === 'Other' ? null : item.places?.latitude)
        const lng = item.longitude || (item.places?.name === 'Other' ? null : item.places?.longitude)
        if (!lat || !lng) return []
        return [{ id: item.id, lat, lng, label: item.title, href: `/items/${item.id}`, color: COLORS[item.status] || COLORS.open }]
      }))
    }
    load()
    supabase.from('drop_off_points').select('id, name, name_zh, building, hours, hours_weekly, phone').order('sort_order').then(({ data }) => {
      if (active) setOffices(data || [])
    })
    const channel = supabase.channel('campus-map').on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, load).subscribe()
    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [])

  return (
    <>
      <PageBand title={t('map')} intro={t('mapIntro')} />
      <div className="wrap section">
        <MiniMap markers={markers} height={520} />
        <HolidayFallback />
        <div className="card-grid office-map-list">
          {offices.map((office) => (
            <article className="office-card" key={office.id}>
              <HoursBadge office={office} />
              <h3>{localizedName(office, lang)}</h3>
              <p className="muted">{localizedBuilding(office.building, lang)}</p>
              <p className="muted">{localizedHours(office.hours, lang)}</p>
              <p className="muted">{office.phone}</p>
              <NextDayOff />
            </article>
          ))}
        </div>
      </div>
    </>
  )
}
