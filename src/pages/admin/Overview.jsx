import { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAuth } from '../../auth'
import { useI18n } from '../../i18n'
import { supabase } from '../../lib/supabase'
import { localizedName } from '../../lib/format'

export default function Overview() {
  const auth = useAuth()
  const { t, lang } = useI18n()
  const [items, setItems] = useState([])

  useEffect(() => {
    if (!supabase) return
    let query = supabase.from('items').select('id, kind, status, created_at, happened_on, returned_at, category_id, place_id, drop_off_id, categories(name, name_zh), places(name, name_zh)')
    if (auth.profile?.role === 'desk') query = query.eq('drop_off_id', auth.profile.desk_office_id)
    query.then(({ data }) => setItems(data || []))
  }, [auth.profile])

  const summary = useMemo(() => {
    const months = []
    const now = new Date()
    for (let index = 5; index >= 0; index -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - index, 1)
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
      months.push({
        month: key,
        posted: items.filter((item) => item.created_at?.slice(0, 7) === key).length,
        returned: items.filter((item) => item.returned_at?.slice(0, 7) === key).length,
      })
    }
    const found = items.filter((item) => item.kind === 'found')
    const returned = found.filter((item) => item.status === 'returned')
    const byCategory = countBy(items, (item) => localizedName(item.categories, lang))
    const byPlace = countBy(items, (item) => localizedName(item.places, lang))
    const listed = found.filter((item) => item.happened_on && item.created_at)
    const listedAvg = average(listed.map((item) => daysBetween(item.happened_on, item.created_at.slice(0, 10))))
    const returnAvg = average(returned.filter((item) => item.returned_at).map((item) => daysBetween(item.happened_on, item.returned_at.slice(0, 10))))
    return { months, byCategory, byPlace, rate: found.length ? Math.round((returned.length / found.length) * 100) : 0, listedAvg, returnAvg }
  }, [items, lang])

  return (
    <div>
      <h1>{t('overview')}</h1>
      <div className="hero-actions">
        <article><strong>{summary.rate}%</strong><span className="muted">{t('returnRate')}</span></article>
        <article><strong>{summary.returnAvg ?? '–'}</strong><span className="muted">{t('avgDays')}</span></article>
        <article><strong>{summary.listedAvg ?? '–'}</strong><span className="muted">{t('foundToListed')}</span></article>
      </div>
      <Chart title={`${t('posted')} / ${t('returned')}`} data={summary.months} x="month" bars={['posted', 'returned']} />
      <Chart title={t('byCategory')} data={summary.byCategory} x="name" bars={['count']} />
      <Chart title={t('byPlace')} data={summary.byPlace} x="name" bars={['count']} />
    </div>
  )
}

function Chart({ title, data, x, bars }) {
  return (
    <div className="chart-card">
      <h2>{title}</h2>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data}>
          <XAxis dataKey={x} />
          <YAxis allowDecimals={false} />
          <Tooltip />
          {bars.map((key) => <Bar key={key} dataKey={key} fill={key === 'returned' ? '#1A9B8A' : '#c6a35a'} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function countBy(rows, label) {
  const map = new Map()
  for (const row of rows) {
    const name = label(row) || '—'
    map.set(name, (map.get(name) || 0) + 1)
  }
  return [...map.entries()].map(([name, count]) => ({ name, count }))
}

function daysBetween(start, end) {
  const [sy, sm, sd] = start.split('-').map(Number)
  const [ey, em, ed] = end.split('-').map(Number)
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000)
}

function average(values) {
  if (!values.length) return null
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
}
