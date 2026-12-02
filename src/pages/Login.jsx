import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'

export default function Login() {
  const auth = useAuth()
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  if (!auth.loading && auth.session) return <Navigate to={location.state?.next || '/'} replace />

  async function onSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await auth.signIn({ email: email.trim(), password })
      navigate(location.state?.next || '/')
    } catch (err) {
      setError(err.message || 'Could not log in.')
      setSaving(false)
    }
  }

  return (
    <div className="wrap section">
      <section className="panel narrow">
        <h1>{t('login')}</h1>
        <form className="stack" onSubmit={onSubmit}>
          <label className="field">
            <span>{t('email')}</span>
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label className="field">
            <span>{t('password')}</span>
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn" type="submit" disabled={saving}>{t('login')}</button>
        </form>
        <p className="muted auth-alt">{t('newHere')} <Link to="/signup">{t('signup')}</Link></p>
      </section>
    </div>
  )
}
