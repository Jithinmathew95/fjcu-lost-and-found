import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../auth'
import { useI18n } from '../../i18n'
import { supabase } from '../../lib/supabase'
import { localizedName } from '../../lib/format'
import { csvFilename, downloadCsv, formatTaipeiStamp } from '../../lib/csv'

const ROLES = ['member', 'desk', 'admin', 'super_admin']

export default function UsersPage() {
  const auth = useAuth()
  const { t, lang } = useI18n()
  const [params] = useSearchParams()
  const applicationsOnly = params.get('alert') === 'applications'
  const [users, setUsers] = useState([])
  const [offices, setOffices] = useState([])
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [sort, setSort] = useState('name')

  function load() {
    supabase.from('profiles').select('id, name, email, role, account_kind, staff_application_status, staff_application_office_id, desk_office_id, created_at').order('name').then(({ data }) => setUsers(data || []))
    supabase.from('drop_off_points').select('id, name, name_zh').order('sort_order').then(({ data }) => setOffices(data || []))
  }

  useEffect(load, [])

  async function setRoleValue(user, nextRole, officeId) {
    setError('')
    const { error: rpcError } = await supabase.rpc('set_user_role', {
      p_user_id: user.id,
      p_role: nextRole,
      p_office_id: nextRole === 'desk' ? Number(officeId) : null,
    })
    if (rpcError) setError(rpcError.message)
    else load()
  }

  const labels = { member: t('roleMember'), desk: t('roleDesk'), admin: t('roleAdmin'), super_admin: t('roleSuper') }
  const officeName = (id) => localizedName(offices.find((office) => office.id === id), lang)

  const shown = users.filter((user) => {
    if (applicationsOnly && user.staff_application_status !== 'pending') return false
    if (role && user.role !== role) return false
    const needle = q.trim().toLowerCase()
    if (!needle) return true
    return (user.name || '').toLowerCase().includes(needle) || (user.email || '').toLowerCase().includes(needle)
  }).sort((a, b) => {
    if (sort === 'newest') return Date.parse(b.created_at) - Date.parse(a.created_at)
    return (a.name || '').localeCompare(b.name || '', lang === 'zh' ? 'zh-Hant' : 'en')
  })

  function exportCsv() {
    downloadCsv(
      csvFilename('users'),
      [t('name'), t('email'), t('accountType'), t('role'), t('office'), t('joined')],
      shown.map((user) => [
        user.name || '',
        user.email || '',
        user.account_kind === 'staff' ? t('staff') : t('student'),
        labels[user.role] || user.role,
        officeName(user.desk_office_id),
        formatTaipeiStamp(user.created_at),
      ]),
    )
  }

  return (
    <div>
      <h1>{t('users')}</h1>
      {applicationsOnly && <p className="muted">{t('dashAlertApps')}</p>}
      {!auth.isSuper && <p>{t('noAccess')}</p>}
      {error && <p className="error">{error}</p>}
      <div className="office-toolbar">
        <label className="field">
          <span>{t('searchLabel')}</span>
          <input placeholder={t('searchUsers')} value={q} onChange={(event) => setQ(event.target.value)} />
        </label>
        <label className="field">
          <span>{t('role')}</span>
          <select value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="">{t('any')}</option>
            {ROLES.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{t('sort')}</span>
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="name">{t('nameAz')}</option>
            <option value="newest">{t('newest')}</option>
          </select>
        </label>
        {auth.isSuper && (
          <div className="toolbar-actions">
            <button className="ghost" type="button" onClick={exportCsv}>{t('exportCsv')}</button>
          </div>
        )}
      </div>
      {shown.map((user) => (
        <UserRow key={user.id} user={user} offices={offices} lang={lang} labels={labels} canEdit={auth.isSuper} onRole={setRoleValue} onReject={async () => {
          const { error: rpcError } = await supabase.rpc('reject_desk_application', { p_user_id: user.id })
          if (rpcError) setError(rpcError.message)
          else load()
        }} />
      ))}
    </div>
  )
}

function UserRow({ user, offices, lang, labels, canEdit, onRole, onReject }) {
  const { t } = useI18n()
  const [role, setRole] = useState(user.role)
  const [officeId, setOfficeId] = useState(user.desk_office_id || user.staff_application_office_id || '')
  return (
    <article className="panel">
      <h2>{user.name}</h2>
      <p className="muted">{user.email} · {user.account_kind === 'staff' ? t('staff') : t('student')}</p>
      {user.staff_application_status === 'pending' && <p>{t('pendingApplication')}</p>}
      <div className="row-actions">
        <select aria-label={t('status')} value={role} disabled={!canEdit} onChange={(event) => setRole(event.target.value)}>
          {ROLES.map((value) => <option key={value} value={value}>{labels[value]}</option>)}
        </select>
        {role === 'desk' && (
          <select aria-label={t('offices')} value={officeId} disabled={!canEdit} onChange={(event) => setOfficeId(event.target.value)}>
            <option value="">{t('offices')}</option>
            {offices.map((office) => <option key={office.id} value={office.id}>{localizedName(office, lang)}</option>)}
          </select>
        )}
        {canEdit && <button className="btn" type="button" onClick={() => onRole(user, role, officeId)}>{t('save')}</button>}
        {canEdit && user.staff_application_status === 'pending' && role === 'desk' && (
          <button className="ghost" type="button" onClick={() => onRole(user, 'desk', officeId || user.staff_application_office_id)}>{t('approveDesk')}</button>
        )}
        {canEdit && user.staff_application_status === 'pending' && (
          <button className="pill pill-reject" type="button" onClick={onReject}>{t('rejectApplication')}</button>
        )}
      </div>
    </article>
  )
}
