import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ConfirmPasswordField, PasswordField } from '../components/PasswordField'
import { SkeletonLines } from '../components/Skeleton'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { MIN_PASSWORD_LENGTH, passwordLongEnough, passwordsMatch } from '../lib/password'
import { usePageTitle } from '../lib/usePageTitle'

export default function ResetPassword() {
  const auth = useAuth()
  const { t } = useI18n()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [waited, setWaited] = useState(false)
  usePageTitle(t('resetPassword'))

  useEffect(() => {
    if (!auth.passwordRecovery || auth.session) return undefined
    const timer = window.setTimeout(() => setWaited(true), 2500)
    return () => window.clearTimeout(timer)
  }, [auth.passwordRecovery, auth.session])

  const ready = auth.passwordRecovery && auth.session

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    if (!passwordLongEnough(password)) {
      setError(t('passwordRule'))
      return
    }
    if (!passwordsMatch(password, confirm)) {
      setError(t('passwordMismatch'))
      return
    }
    setSaving(true)
    try {
      await auth.changePassword({ password, confirmPassword: confirm })
      await auth.signOut()
      navigate('/login', { replace: true, state: { notice: t('passwordChanged') } })
    } catch (err) {
      setError(err.code === 'password_mismatch' ? t('passwordMismatch') : (err.message || t('resetInvalid')))
      setSaving(false)
    }
  }

  if (auth.loading || (auth.passwordRecovery && !auth.session && !waited)) {
    return <div className="wrap section"><SkeletonLines count={4} /></div>
  }

  if (!ready) {
    return (
      <div className="wrap section">
        <section className="panel narrow">
          <h1>{t('resetPassword')}</h1>
          <p>{t('resetInvalid')}</p>
          <p><Link to="/forgot-password">{t('requestNewLink')}</Link></p>
        </section>
      </div>
    )
  }

  return (
    <div className="wrap section">
      <section className="panel narrow">
        <h1>{t('resetPassword')}</h1>
        <form className="stack" onSubmit={onSubmit}>
          <PasswordField
            id="reset-password"
            name="new-password"
            label={t('newPassword')}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            hint={t('passwordRule')}
          />
          <ConfirmPasswordField
            id="reset-confirm"
            password={password}
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            minLength={MIN_PASSWORD_LENGTH}
          />
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" type="submit" disabled={saving || !passwordLongEnough(password) || !passwordsMatch(password, confirm)}>{t('savePassword')}</button>
        </form>
      </section>
    </div>
  )
}
