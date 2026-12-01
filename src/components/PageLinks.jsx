import { Link } from 'react-router-dom'
import { useAuth } from '../auth'

export default function PageLinks() {
  const auth = useAuth()
  return (
    <nav className="links">
      <Link to="/">Home</Link>
      <Link to="/claims">My claims</Link>
      {auth?.profile?.role === 'admin' && <Link to="/admin">Admin</Link>}
      {auth?.session ? (
        <button type="button" onClick={() => auth.signOut()}>Log out</button>
      ) : (
        <Link to="/login">Log in</Link>
      )}
    </nav>
  )
}
