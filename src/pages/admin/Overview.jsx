import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { SkeletonLines } from '../../components/Skeleton'
import { useAuth } from '../../auth'
import { useI18n } from '../../i18n'
import { localizedName } from '../../lib/format'
import { taipeiDay } from '../../lib/hours'
import { supabase } from '../../lib/supabase'

const PIE_COLORS = {
  open: '#3e5870',
  returned: '#1a9b8a',
  claimed: '#c6a35a',
  archived: '#8d8a85',
}

function shiftDay(day, delta) {
  return taipeiDay(new Date(Date.parse(`${day}T00:00:00+08:00`) + delta * 86400000))
}

function lastYear(day) {
  const [year, month, date] = day.split('-')
  const guess = `${Number(year) - 1}-${month}-${date}`
  if (taipeiDay(new Date(`${guess}T00:00:00+08:00`)) === guess) return guess
  return `${Number(year) - 1}-${month}-28`
}

function inclusiveDays(start, end) {
  return Math.round((Date.parse(`${end}T00:00:00+08:00`) - Date.parse(`${start}T00:00:00+08:00`)) / 86400000) + 1
}

function presetRange(id, today) {
  if (id === '7') return { start: shiftDay(today, -6), end: today }
  if (id === '30') return { start: shiftDay(today, -29), end: today }
  if (id === 'semester') {
    const year = Number(today.slice(0, 4))
    const start = today >= `${year}-09-01` ? `${year}-09-01` : `${year - 1}-09-01`
    return { start, end: today }
  }
  return { start: lastYear(today), end: today }
}

function showNumber(value, suffix = '') {
  if (value == null) return '—'
  return `${value}${suffix}`
}

function formatChartDate(iso, bucket, lang) {
  const [, month, day] = String(iso).slice(0, 10).split('-').map(Number)
  if (lang === 'zh') {
    const text = `${month}月${day}日`
    return bucket === 'week' ? `${text}當週` : text
  }
  const monthName = new Date(2000, month - 1, day).toLocaleDateString('en-GB', { month: 'short' })
  const text = `${day} ${monthName}`
  return bucket === 'week' ? `Week of ${text}` : text
}

function pieLabel({ percent, value }) {
  if (!value) return null
  return `${Math.round(percent * 100)}%`
}

export default function Overview() {
  const auth = useAuth()
  const { t, lang } = useI18n()
  const today = taipeiDay()
  const initial = presetRange('30', today)
  const [start, setStart] = useState(initial.start)
  const [end, setEnd] = useState(initial.end)
  const [preset, setPreset] = useState('30')
  const [officeId, setOfficeId] = useState('')
  const [offices, setOffices] = useState([])
  const [summary, setSummary] = useState(null)
  const [updatedAt, setUpdatedAt] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const desk = auth.profile?.role === 'desk'
  const rangeError = start > end
    ? t('dashStartAfterEnd')
    : inclusiveDays(start, end) > 366
      ? t('dashRangeTooLong')
      : ''

  useEffect(() => {
    if (!supabase) return
    supabase.from('drop_off_points').select('id, name, name_zh').order('sort_order').then(({ data }) => setOffices(data || []))
  }, [])

  useEffect(() => {
    if (!supabase || !auth.profile) return undefined
    if (rangeError) {
      setSummary(null)
      setLoading(false)
      setError('')
      return undefined
    }
    let active = true
    setLoading(true)
    const args = { p_start: start, p_end: end }
    if (!desk && officeId) args.p_office = Number(officeId)
    supabase.rpc('dashboard_summary', args).then(({ data, error: rpcError }) => {
      if (!active) return
      if (rpcError) {
        setError(rpcError.message)
        setSummary(null)
      } else {
        setError('')
        setSummary(data)
        setUpdatedAt(new Date().toLocaleString(lang === 'zh' ? 'zh-TW' : 'en-GB', { timeZone: 'Asia/Taipei' }))
      }
      setLoading(false)
    })
    const channel = supabase.channel('dashboard-summary')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, () => setTick((value) => value + 1))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'claims' }, () => setTick((value) => value + 1))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pickup_bookings' }, () => setTick((value) => value + 1))
      .subscribe()
    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [auth.profile, desk, start, end, officeId, rangeError, tick, lang])

  const deskOffice = offices.find((office) => String(office.id) === String(auth.profile?.desk_office_id))
  const categories = (summary?.by_category || []).map((row) => ({
    name: lang === 'zh' ? row.name_zh : row.name,
    count: row.count,
  }))
  const statuses = (summary?.by_status || [])
    .filter((row) => row.count > 0)
    .map((row) => ({
      ...row,
      label: t(`dashStatus_${row.status}`),
    }))
  const series = (summary?.series || []).map((point) => ({
    ...point,
    label: formatChartDate(point.date, summary.bucket, lang),
  }))
  const seriesHasData = series.some((point) => point.found || point.returned)
  const kpis = summary?.kpis
  const barHeight = Math.max(280, categories.length * 36 + 48)

  function applyPreset(id) {
    const next = presetRange(id, taipeiDay())
    setStart(next.start)
    setEnd(next.end)
    setPreset(id)
  }

  function changeStart(value) {
    setStart(value)
    setPreset('')
  }

  function changeEnd(value) {
    setEnd(value)
    setPreset('')
  }

  return (
    <div className="dash-board">
      <h1>{t('dashTitle')}</h1>
      <p className="dash-links">
        <Link to="/admin/claims">{t('claimsQueue')}</Link>
        <Link to="/admin/items">{t('items')}</Link>
        <Link to="/admin/pickups">{t('todayPickups')}</Link>
        {auth.isAdmin && <Link to="/admin/users">{t('users')}</Link>}
      </p>

      <div className="dash-controls">
        <label className="field">
          <span>{t('dashStart')}</span>
          <input type="date" value={start} onChange={(event) => changeStart(event.target.value)} />
        </label>
        <label className="field">
          <span>{t('dashEnd')}</span>
          <input type="date" value={end} onChange={(event) => changeEnd(event.target.value)} />
        </label>
        <div className="dash-presets">
          {[['7', 'dashLast7'], ['30', 'dashLast30'], ['semester', 'dashSemester'], ['year', 'dashLast12']].map(([id, key]) => (
            <button
              key={id}
              className={preset === id ? 'ghost is-selected' : 'ghost'}
              type="button"
              aria-pressed={preset === id}
              onClick={() => applyPreset(id)}
            >
              {t(key)}
            </button>
          ))}
        </div>
        {desk ? (
          <p className="dash-office">{t('dashOffice')}: {deskOffice ? localizedName(deskOffice, lang) : '—'}</p>
        ) : (
          <label className="field">
            <span>{t('dashOffice')}</span>
            <select value={officeId} onChange={(event) => setOfficeId(event.target.value)}>
              <option value="">{t('dashAllOffices')}</option>
              {offices.map((office) => <option key={office.id} value={office.id}>{localizedName(office, lang)}</option>)}
            </select>
          </label>
        )}
      </div>

      {rangeError && <p className="error" role="alert">{rangeError}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {loading && !rangeError && <SkeletonLines count={6} />}

      {!loading && summary && (
        <>
          <div className="kpi-grid">
            <Kpi title={t('dashFound')} value={showNumber(kpis.found_items)} how={t('dashFoundHow')} />
            <Kpi title={t('dashReturnRate')} value={showNumber(kpis.return_rate, '%')} how={t('dashReturnRateHow')} />
            <Kpi title={t('dashAvgDays')} value={kpis.avg_days_to_return == null ? '—' : `${kpis.avg_days_to_return} ${t('dashUnitDays')}`} how={t('dashAvgDaysHow')} />
            <Kpi title={t('dashPending')} value={showNumber(kpis.pending_claims)} how={t('dashPendingHow')} />
          </div>

          <div className="dash-charts">
            <article className="chart-card">
              <h2>{t('dashBarTitle')}</h2>
              {categories.length === 0 ? <p className="empty">{t('dashNoItems')}</p> : (
                <ResponsiveContainer width="100%" height={barHeight}>
                  <BarChart data={categories} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                    <CartesianGrid stroke="#e3ddd4" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={132} interval={0} />
                    <Tooltip formatter={(value) => [value, t('dashFound')]} />
                    <Bar dataKey="count" name={t('dashFound')} fill="#3e5870" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </article>
            <article className="chart-card">
              <h2>{t('dashPieTitle')}</h2>
              {statuses.length === 0 ? <p className="empty">{t('dashNoItems')}</p> : (
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie
                      data={statuses}
                      dataKey="count"
                      nameKey="label"
                      outerRadius={90}
                      label={pieLabel}
                      stroke={statuses.length === 1 ? 'none' : '#fff'}
                    >
                      {statuses.map((row) => (
                        <Cell
                          key={row.status}
                          fill={PIE_COLORS[row.status]}
                          stroke={statuses.length === 1 ? 'none' : '#fff'}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value, name) => [value, name]} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </article>
            <article className="chart-card dash-line">
              <h2>{summary.bucket === 'week' ? t('dashLineTitleWeek') : t('dashLineTitleDay')}</h2>
              {!seriesHasData ? <p className="empty">{t('dashNoItems')}</p> : (
                <ResponsiveContainer width="100%" height={280}>
                  <LineChart data={series}>
                    <CartesianGrid stroke="#e3ddd4" />
                    <XAxis dataKey="label" interval="preserveStartEnd" minTickGap={24} />
                    <YAxis allowDecimals={false} label={{ value: t('dashAxisItems'), angle: -90, position: 'insideLeft' }} />
                    <Tooltip formatter={(value, name) => [value, name]} />
                    <Legend />
                    <Line type="linear" dataKey="found" name={t('dashFound')} stroke="#3e5870" strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="linear" dataKey="returned" name={t('statusReturned')} stroke="#1a9b8a" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </article>
          </div>

          <section className="dash-attention">
            <h2>{t('dashNeedsAttention')}</h2>
            <div className="alert-grid">
              <Alert to="/admin/claims?alert=pending2" count={summary.alerts.pending_claims_over_2_days} label={t('dashAlertClaims')} />
              <Alert to="/admin/items?alert=open30" count={summary.alerts.open_over_30_days} label={t('dashAlertOpen')} />
              <Alert to="/admin/pickups" count={summary.alerts.pickups_today} label={t('dashAlertPickups')} />
              {summary.alerts.staff_applications != null && (
                <Alert to="/admin/users?alert=applications" count={summary.alerts.staff_applications} label={t('dashAlertApps')} />
              )}
            </div>
          </section>
        </>
      )}

      <p className="dash-updated">
        {updatedAt ? t('dashUpdated').replace('{time}', updatedAt) : ''}
        {' '}
        <button className="ghost" type="button" onClick={() => setTick((value) => value + 1)}>{t('refresh')}</button>
      </p>

      <details className="dash-defs">
        <summary>{t('dashDefinitions')}</summary>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t('dashDefName')}</th>
                <th>{t('dashDefTable')}</th>
                <th>{t('dashDefDate')}</th>
                <th>{t('dashDefFilter')}</th>
                <th>{t('dashDefFormula')}</th>
                <th>{t('dashDefUnit')}</th>
              </tr>
            </thead>
            <tbody>
              {definitionRows(t).map((row) => (
                <tr key={row.name}>
                  <td>{row.name}</td>
                  <td>{row.table}</td>
                  <td>{row.date}</td>
                  <td>{row.filter}</td>
                  <td>{row.formula}</td>
                  <td>{row.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}

function Kpi({ title, value, how }) {
  return (
    <article className="kpi-card">
      <p className="muted">{title}</p>
      <strong>{value}</strong>
      <p className="kpi-how">{how}</p>
    </article>
  )
}

function Alert({ to, count, label }) {
  if (!count) {
    return (
      <div className="alert-card is-zero">
        <strong>{count}</strong>
        <span>{label}</span>
      </div>
    )
  }
  return (
    <Link className="alert-card" to={to}>
      <strong>{count}</strong>
      <span>{label}</span>
    </Link>
  )
}

function definitionRows(t) {
  return [
    { name: t('dashFound'), table: t('dashTableItems'), date: t('dashDateFound'), filter: t('dashDefFoundFilter'), formula: t('dashDefFoundFormula'), unit: t('dashUnitItems') },
    { name: t('dashReturnRate'), table: t('dashTableItems'), date: t('dashDateFound'), filter: t('dashDefFoundFilter'), formula: t('dashDefRateFormula'), unit: '%' },
    { name: t('dashAvgDays'), table: t('dashTableItems'), date: t('dashDateReturned'), filter: t('dashDefAvgFilter'), formula: t('dashDefAvgFormula'), unit: t('dashUnitDays') },
    { name: t('dashPending'), table: t('dashTableClaims'), date: t('dashDefNow'), filter: t('dashDefPendingFilter'), formula: t('dashDefPendingFormula'), unit: t('dashUnitClaims') },
    { name: t('dashBarTitle'), table: t('dashTableItemsCategories'), date: t('dashDateFound'), filter: t('dashDefFoundFilter'), formula: t('dashDefBarFormula'), unit: t('dashUnitItems') },
    { name: t('dashPieTitle'), table: t('dashTableItems'), date: t('dashDateFound'), filter: t('dashDefFoundFilter'), formula: t('dashDefPieFormula'), unit: t('dashUnitItems') },
    { name: t('dashLineTitleDay'), table: t('dashTableItems'), date: t('dashDateFoundReturned'), filter: t('dashDefLineFilter'), formula: t('dashDefLineFormula'), unit: t('dashUnitItems') },
    { name: t('dashDemoHistory'), table: t('dashTableItems'), date: t('dashDateFound'), filter: t('dashDefDemoFilter'), formula: t('dashDefDemoFormula'), unit: t('dashUnitItems') },
  ]
}
