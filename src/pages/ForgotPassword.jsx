import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { usePageTitle } from '../lib/usePageTitle'

function isRateLimit(error) {
  const text = `${error?.code || ''} ${error?.message || ''}`.toLowerCase()
  return error?.status === 429 || text.includes('rate limit') || text.includes('over_email_send_rate_limit')
}

export default function ForgotPassword() {
  const { t } = useI18n()
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  usePageTitle(t('forgotPassword'))

  async function onSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setSaving(false)
    if (resetError && isRateLimit(resetError)) {
      setError(t('resetRateLimit'))
      return
    }
    setMessage(t('resetSent'))
  }

  return (
    <div className="wrap section">
      <section className="panel narrow">
        <h1>{t('forgotPassword')}</h1>
        <form className="stack" onSubmit={onSubmit}>
          <label className="field">
            <span>{t('email')}</span>
            <input type="email" name="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          {message && <p role="status">{message}</p>}
          <button className="btn" type="submit" disabled={saving}>{t('sendReset')}</button>
        </form>
        <p className="muted auth-alt"><Link to="/login">{t('login')}</Link></p>
      </section>
    </div>
  )
}
