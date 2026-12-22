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
  claimed: '#c4622d',
  returned: '#1a9b8a',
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

export default function Overview() {
  const auth = useAuth()
  const { t, lang } = useI18n()
  const today = taipeiDay()
  const initial = presetRange('30', today)
  const [start, setStart] = useState(initial.start)
  const [end, setEnd] = useState(initial.end)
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
  const statuses = (summary?.by_status || []).map((row) => ({
    ...row,
    label: t(`dashStatus_${row.status}`),
  }))
  const series = summary?.series || []
  const seriesHasData = series.some((point) => point.found || point.returned)
  const kpis = summary?.kpis

  function applyPreset(id) {
    const next = presetRange(id, taipeiDay())
    setStart(next.start)
    setEnd(next.end)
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
          <input type="date" value={start} onChange={(event) => setStart(event.target.value)} />
        </label>
        <label className="field">
          <span>{t('dashEnd')}</span>
          <input type="date" value={end} onChange={(event) => setEnd(event.target.value)} />
        </label>
        <div className="dash-presets">
          <button className="ghost" type="button" onClick={() => applyPreset('7')}>{t('dashLast7')}</button>
          <button className="ghost" type="button" onClick={() => applyPreset('30')}>{t('dashLast30')}</button>
          <button className="ghost" type="button" onClick={() => applyPreset('semester')}>{t('dashSemester')}</button>
          <button className="ghost" type="button" onClick={() => applyPreset('year')}>{t('dashLast12')}</button>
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
            <Kpi title={t('dashAvgDays')} value={showNumber(kpis.avg_days_to_return)} how={t('dashAvgDaysHow')} />
            <Kpi title={t('dashPending')} value={showNumber(kpis.pending_claims)} how={t('dashPendingHow')} />
          </div>

          <div className="dash-charts">
            <article className="chart-card">
              <h2>{t('dashBarTitle')}</h2>
              {categories.length === 0 ? <p className="empty">{t('dashNoItems')}</p> : (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={categories}>
                    <CartesianGrid stroke="#e3ddd4" />
                    <XAxis dataKey="name" label={{ value: t('dashAxisCategory'), position: 'insideBottom', offset: -2 }} />
                    <YAxis allowDecimals={false} label={{ value: t('dashAxisItems'), angle: -90, position: 'insideLeft' }} />
                    <Tooltip />
                    <Bar dataKey="count" name={t('dashFound')} fill="#3e5870" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </article>
            <article className="chart-card">
              <h2>{t('dashPieTitle')}</h2>
              {kpis.found_items === 0 ? <p className="empty">{t('dashNoItems')}</p> : (
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie data={statuses} dataKey="count" nameKey="label" outerRadius={90} label>
                      {statuses.map((row) => <Cell key={row.status} fill={PIE_COLORS[row.status]} />)}
                    </Pie>
                    <Tooltip />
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
                    <XAxis dataKey="date" label={{ value: summary.bucket === 'week' ? t('dashAxisWeek') : t('dashAxisDay'), position: 'insideBottom', offset: -2 }} />
                    <YAxis allowDecimals={false} label={{ value: t('dashAxisItems'), angle: -90, position: 'insideLeft' }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="found" name={t('dashFound')} stroke="#3e5870" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="returned" name={t('statusReturned')} stroke="#1a9b8a" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </article>
          </div>

          <div className="alert-grid">
            <Alert to="/admin/claims" count={summary.alerts.pending_claims_over_2_days} label={t('dashAlertClaims')} />
            <Alert to="/admin/items" count={summary.alerts.open_over_30_days} label={t('dashAlertOpen')} />
            <Alert to="/admin/pickups" count={summary.alerts.pickups_today} label={t('dashAlertPickups')} />
            {summary.alerts.staff_applications != null && (
              <Alert to="/admin/users" count={summary.alerts.staff_applications} label={t('dashAlertApps')} />
            )}
          </div>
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
  return (
    <Link className={count ? 'alert-card' : 'alert-card is-zero'} to={to}>
      <strong>{count}</strong>
      <span>{label}</span>
    </Link>
  )
}

function definitionRows(t) {
  return [
    { name: t('dashFound'), table: 'items', date: 'happened_on', filter: t('dashDefFoundFilter'), formula: t('dashDefFoundFormula'), unit: t('dashUnitItems') },
    { name: t('dashReturnRate'), table: 'items', date: 'happened_on', filter: t('dashDefFoundFilter'), formula: t('dashDefRateFormula'), unit: '%' },
    { name: t('dashAvgDays'), table: 'items', date: 'returned_at', filter: t('dashDefAvgFilter'), formula: t('dashDefAvgFormula'), unit: t('dashUnitDays') },
    { name: t('dashPending'), table: 'claims', date: t('dashDefNow'), filter: t('dashDefPendingFilter'), formula: t('dashDefPendingFormula'), unit: t('dashUnitClaims') },
    { name: t('dashBarTitle'), table: 'items, categories', date: 'happened_on', filter: t('dashDefFoundFilter'), formula: t('dashDefBarFormula'), unit: t('dashUnitItems') },
    { name: t('dashPieTitle'), table: 'items', date: 'happened_on', filter: t('dashDefFoundFilter'), formula: t('dashDefPieFormula'), unit: t('dashUnitItems') },
    { name: t('dashLineTitleDay'), table: 'items', date: 'happened_on, returned_at', filter: t('dashDefLineFilter'), formula: t('dashDefLineFormula'), unit: t('dashUnitItems') },
  ]
}
