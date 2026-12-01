import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { localizedName } from '../lib/format'

export default function Signup() {
  const auth = useAuth()
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accountKind, setAccountKind] = useState('student')
  const [desk, setDesk] = useState(false)
  const [officeId, setOfficeId] = useState('')
  const [offices, setOffices] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!supabase) return
    supabase.from('drop_off_points').select('id, name, name_zh').order('sort_order').then(({ data }) => setOffices(data || []))
  }, [])

  if (!auth.loading && auth.session) return <Navigate to={location.state?.next || '/'} replace />

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    if (!name.trim()) {
      setError(t('enterName'))
      return
    }
    if (desk && !officeId) {
      setError(t('needOffice'))
      return
    }
    setSaving(true)
    try {
      await auth.signUp({
        name,
        email: email.trim(),
        password,
        accountKind,
        deskOfficeId: desk ? officeId : '',
      })
      navigate(location.state?.next || '/')
    } catch (err) {
      setError(err.message || 'Could not sign up.')
      setSaving(false)
    }
  }

  return (
    <section className="panel narrow">
      <h1>{t('signup')}</h1>
      <form className="stack" onSubmit={onSubmit}>
        <input placeholder={t('name')} value={name} onChange={(event) => setName(event.target.value)} required />
        <input type="email" placeholder={t('email')} value={email} onChange={(event) => setEmail(event.target.value)} required />
        <input type="password" placeholder={t('password')} value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} required />
        <label>{t('accountKind')}</label>
        <select aria-label={t('accountKind')} value={accountKind} onChange={(event) => setAccountKind(event.target.value)}>
          <option value="student">{t('student')}</option>
          <option value="staff">{t('staff')}</option>
        </select>
        <label className="check">
          <input type="checkbox" checked={desk} onChange={(event) => setDesk(event.target.checked)} />
          <span>{t('deskCheck')}</span>
        </label>
        {desk && (
          <select aria-label={t('dropOff')} value={officeId} onChange={(event) => setOfficeId(event.target.value)}>
            <option value="">{t('dropOff')}</option>
            {offices.map((office) => <option key={office.id} value={office.id}>{localizedName(office, lang)}</option>)}
          </select>
        )}
        {error && <p className="error">{error}</p>}
        <button className="btn" type="submit" disabled={saving}>{saving ? t('creating') : t('signup')}</button>
      </form>
      <p className="muted">{t('haveAccount')} <Link to="/login">{t('login')}</Link></p>
    </section>
  )
}
