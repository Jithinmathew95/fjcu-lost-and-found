import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'

export default function Profile() {
  const auth = useAuth()
  const { t } = useI18n()
  const location = useLocation()
  const navigate = useNavigate()
  const [name, setName] = useState(auth.profile?.name || '')
  const [kind, setKind] = useState(auth.profile?.account_kind || 'student')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!auth.profile) return
    setName(auth.profile.name || '')
    setKind(auth.profile.account_kind || 'student')
  }, [auth.profile])

  if (auth.loading) return <div className="wrap section"><p>{t('loading')}</p></div>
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
    const { error: passwordError } = await supabase.auth.updateUser({ password })
    if (passwordError) setError(passwordError.message)
    else {
      setPassword('')
      setMessage(t('saved'))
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
    <section className="panel narrow">
      <h1>{t('profile')}</h1>
      {auth.profile?.staff_application_status === 'pending' && <p>{t('deskPending')}</p>}
      <form className="stack" onSubmit={save}>
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder={t('name')} />
        <label>{t('accountKind')}
          <select value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="student">{t('student')}</option>
            <option value="staff">{t('staff')}</option>
          </select>
        </label>
        <button className="btn" type="submit">{t('saveProfile')}</button>
      </form>
      <form className="stack" onSubmit={changePassword}>
        <input type="password" minLength={6} placeholder={t('newPassword')} value={password} onChange={(event) => setPassword(event.target.value)} required />
        <button className="ghost" type="submit">{t('changePassword')}</button>
      </form>
      <p className="muted">{t('deleteWarn')}</p>
      <button className="pill pill-reject" type="button" onClick={removeAccount}>{t('deleteAccount')}</button>
      {message && <p>{message}</p>}
      {error && <p className="error">{error}</p>}
    </section>
  )
}
