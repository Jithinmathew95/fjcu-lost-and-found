import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import PageCard from '../components/PageCard'
import { useAuth } from '../auth'

export default function Signup() {
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  if (!auth.loading && auth.session) return <Navigate to={location.state?.next || '/'} replace />

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    if (!name.trim()) {
      setError('Enter your name.')
      return
    }
    setSaving(true)
    try {
      await auth.signUp({ name, email: email.trim(), password })
      navigate(location.state?.next || '/')
    } catch (err) {
      setError(err.message || 'Could not sign up.')
      setSaving(false)
    }
  }

  return (
    <PageCard title="Sign up">
      <form className="stack" onSubmit={onSubmit}>
        <input placeholder="Name" value={name} onChange={(event) => setName(event.target.value)} required />
        <input type="email" placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <input type="password" placeholder="Password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={6} required />
        {error && <p className="error">{error}</p>}
        <button className="btn" type="submit" disabled={saving}>{saving ? 'Creating account…' : 'Sign up'}</button>
      </form>
      <p className="muted">Already have an account? <Link to="/login">Log in</Link></p>
    </PageCard>
  )
}
