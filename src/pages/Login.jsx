import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import PageCard from '../components/PageCard'
import { useAuth } from '../auth'

export default function Login() {
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  if (!auth.loading && auth.session) return <Navigate to={location.state?.next || '/'} replace />

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    setSaving(true)
    try {
      await auth.signIn({ email: email.trim(), password })
      navigate(location.state?.next || '/')
    } catch (err) {
      setError(err.message || 'Could not log in.')
      setSaving(false)
    }
  }

  return (
    <PageCard title="Log in">
      <form className="stack" onSubmit={onSubmit}>
        <input type="email" placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <input type="password" placeholder="Password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        {error && <p className="error">{error}</p>}
        <button className="btn" type="submit" disabled={saving}>{saving ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p className="muted">New here? <Link to="/signup">Sign up</Link></p>
    </PageCard>
  )
}
