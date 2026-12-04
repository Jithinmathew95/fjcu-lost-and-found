import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { SkeletonLines } from '../components/Skeleton'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { ConfirmPasswordField, PasswordField } from '../components/PasswordField'
import { passwordsMatch } from '../lib/password'
import { supabase } from '../lib/supabase'

export default function Profile() {
  const auth = useAuth()
  const { t } = useI18n()
  const location = useLocation()
  const navigate = useNavigate()
  const [name, setName] = useState(auth.profile?.name || '')
  const [kind, setKind] = useState(auth.profile?.account_kind || 'student')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!auth.profile) return
    setName(auth.profile.name || '')
    setKind(auth.profile.account_kind || 'student')
  }, [auth.profile])

  if (auth.loading) return <div className="wrap section"><SkeletonLines count={4} /></div>
  if (!auth.session) return <Navigate to="/login" replace state={{ next: location.pathname }} />

  async function save(event) {
    event.preventDefault()
    setError('')
    const { error: updateError } = await supabase.from('profiles').update({
      name: name.trim(),
      account_kind: kind,
    }).eq('id', auth.session.user.id)
    if (updateError) setError(updateError.message)
    else {
      await auth.refreshProfile()
      setMessage(t('saved'))
    }
  }

  async function changePassword(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!passwordsMatch(password, confirm)) {
      setError(t('passwordMismatch'))
      return
    }
    try {
      await auth.changePassword({ password, confirmPassword: confirm })
      setPassword('')
      setConfirm('')
      setMessage(t('saved'))
    } catch (err) {
      setError(err.code === 'password_mismatch' ? t('passwordMismatch') : err.message)
    }
  }

  async function removeAccount() {
    if (!window.confirm(t('deleteConfirm'))) return
    const { error: deleteError } = await supabase.rpc('delete_own_account')
    if (deleteError) {
      setError(deleteError.message)
      return
    }
    await auth.signOut()
    navigate('/')
  }

  return (
    <div className="wrap section">
      <section className="panel narrow">
        <h1>{t('profile')}</h1>
        {auth.profile?.staff_application_status === 'pending' && <p>{t('deskPending')}</p>}
        <div className="form-sections">
          <form className="form-block" onSubmit={save}>
            <h2>{t('yourDetails')}</h2>
            <label className="field">
              <span>{t('name')}</span>
              <input value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label className="field">
              <span>{t('accountKind')}</span>
              <select value={kind} onChange={(event) => setKind(event.target.value)}>
                <option value="student">{t('student')}</option>
                <option value="staff">{t('staff')}</option>
              </select>
            </label>
            <button className="btn" type="submit">{t('saveProfile')}</button>
          </form>
          <form className="form-block" onSubmit={changePassword}>
            <h2>{t('changePassword')}</h2>
            <PasswordField
              id="profile-password"
              name="new-password"
              label={t('newPassword')}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              minLength={6}
            />
            <ConfirmPasswordField
              id="profile-confirm"
              password={password}
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
            <button className="ghost" type="submit" disabled={!passwordsMatch(password, confirm)}>{t('changePassword')}</button>
          </form>
          <section className="form-block">
            <h2>{t('deleteHeading')}</h2>
            <p className="muted">{t('deleteWarn')}</p>
            <button className="pill pill-reject" type="button" onClick={removeAccount}>{t('deleteAccount')}</button>
          </section>
        </div>
        {message && <p>{message}</p>}
        {error && <p className="error">{error}</p>}
      </section>
    </div>
  )
}
