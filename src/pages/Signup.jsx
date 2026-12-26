import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { ConfirmPasswordField, PasswordField } from '../components/PasswordField'
import { MIN_PASSWORD_LENGTH, passwordStrength, passwordsMatch } from '../lib/password'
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
  const [confirm, setConfirm] = useState('')
  const [accountKind, setAccountKind] = useState('student')
  const [desk, setDesk] = useState(false)
  const [officeId, setOfficeId] = useState('')
  const [offices, setOffices] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const strength = passwordStrength(password)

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
    if (!passwordsMatch(password, confirm)) {
      setError(t('passwordMismatch'))
      return
    }
    setSaving(true)
    try {
      await auth.signUp({
        name,
        email: email.trim(),
        password,
        confirmPassword: confirm,
        accountKind,
        deskOfficeId: desk ? officeId : '',
      })
      navigate(location.state?.next || '/')
    } catch (err) {
      setError(err.code === 'password_mismatch' ? t('passwordMismatch') : (err.message || t('couldNotSignup')))
      setSaving(false)
    }
  }

  return (
    <div className="wrap section">
      <section className="panel narrow">
        <h1>{t('signup')}</h1>
        <form className="stack" onSubmit={onSubmit}>
          <label className="field">
            <span>{t('name')}</span>
            <input value={name} onChange={(event) => setName(event.target.value)} required />
          </label>
          <label className="field">
            <span>{t('email')}</span>
            <input type="email" name="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <PasswordField
            id="signup-password"
            name="new-password"
            label={t('password')}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            hint={t('passwordRule')}
          />
          {strength && (
            <p className={`password-strength is-${strength}`} role="status">
              {t('passwordStrength')}: {t(strength === 'strong' ? 'passwordStrong' : strength === 'ok' ? 'passwordOk' : 'passwordWeak')}
            </p>
          )}
          <ConfirmPasswordField
            id="signup-confirm"
            password={password}
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            minLength={MIN_PASSWORD_LENGTH}
          />
          <label className="field">
            <span>{t('accountKind')}</span>
            <select value={accountKind} onChange={(event) => setAccountKind(event.target.value)}>
              <option value="student">{t('student')}</option>
              <option value="staff">{t('staff')}</option>
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={desk}
              onChange={(event) => {
                setDesk(event.target.checked)
                if (!event.target.checked) setOfficeId('')
              }}
            />
            <span className="check-copy">
              {t('deskCheck')}
              <small>{t('deskHint')}</small>
            </span>
          </label>
          {desk && (
            <label className="field">
              <span>{t('dropOff')}</span>
              <select value={officeId} onChange={(event) => setOfficeId(event.target.value)}>
                <option value="">{t('any')}</option>
                {offices.map((office) => <option key={office.id} value={office.id}>{localizedName(office, lang)}</option>)}
              </select>
            </label>
          )}
          {error && <p className="error">{error}</p>}
          <button className="btn" type="submit" disabled={saving || !passwordsMatch(password, confirm)}>{saving ? t('creating') : t('signup')}</button>
        </form>
        <p className="muted auth-alt">{t('haveAccount')} <Link to="/login">{t('login')}</Link></p>
      </section>
    </div>
  )
}
