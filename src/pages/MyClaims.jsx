import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import PageCard from '../components/PageCard'
import { useAuth } from '../auth'
import { supabase } from '../lib/supabase'
import { formatSent } from '../lib/format'
import { signedPhotoMap } from '../lib/photos'

const STEPS = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'under_review', label: 'Under review' },
  { key: 'approved', label: 'Approved' },
  { key: 'collected', label: 'Collected' },
]

function stepState(status) {
  if (status === 'collected') return { done: 4, current: '' }
  if (status === 'approved') return { done: 3, current: 'approved' }
  return { done: 1, current: 'under_review' }
}

function photoHidden(item) {
  return !item || item.categories?.slug === 'id_cards' || item.photo_path?.includes('/id/')
}

export default function MyClaims() {
  const auth = useAuth()
  const location = useLocation()
  const [claims, setClaims] = useState([])
  const [photos, setPhotos] = useState({})
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase || !auth.session) return
    let active = true
    supabase
      .from('claims')
      .select(`
        id, status, created_at, proof,
        items (
          id, title, photo_path, happened_on,
          categories (slug),
          places (name),
          drop_off_points (name, hours, building, room)
        )
      `)
      .order('created_at', { ascending: false })
      .then(async ({ data, error: loadError }) => {
        if (!active) return
        if (loadError) {
          setError(loadError.message)
          return
        }
        const rows = data || []
        setClaims(rows)
        const paths = rows
          .map((claim) => claim.items)
          .filter((item) => !photoHidden(item))
          .map((item) => item.photo_path)
        setPhotos(await signedPhotoMap(paths))
      })
    return () => {
      active = false
    }
  }, [auth.session])

  if (auth.loading) return <PageCard title="My claims"><p className="empty">Loading…</p></PageCard>
  if (!auth.session) return <Navigate to="/login" replace state={{ next: location.pathname }} />

  return (
    <PageCard title="My claims">
      {error && <p className="error">{error}</p>}
      {claims.length === 0 && <p className="empty">You have not claimed anything yet.</p>}
      {claims.map((claim) => {
        const item = claim.items
        const hidden = photoHidden(item)
        const photoUrl = item ? photos[item.photo_path] : ''
        const progress = stepState(claim.status)
        const pickup = item?.drop_off_points
        return (
          <article key={claim.id}>
            <div className="item-row">
              {hidden || !photoUrl ? <span className="thumb placeholder" /> : <img className="thumb" src={photoUrl} alt="" />}
              <div className="grow">
                <h3>{item ? <Link className="title-link" to={`/items/${item.id}`}>{item.title}</Link> : 'Item'}</h3>
                <p className="muted">{formatSent(claim.created_at)}</p>
              </div>
              {claim.status === 'rejected' ? (
                <span className="pill pill-returned">Not approved</span>
              ) : claim.status === 'collected' ? (
                <span className="pill pill-returned">Collected</span>
              ) : claim.status === 'approved' ? (
                <span className="pill pill-open">Approved</span>
              ) : (
                <span className="pill pill-pending">Pending</span>
              )}
            </div>
            {claim.status === 'rejected' ? (
              <p className="muted">Not approved</p>
            ) : (
              <ol className="stepper">
                {STEPS.map((step, index) => {
                  const done = index < progress.done && step.key !== progress.current
                  const current = step.key === progress.current
                  return (
                    <li key={step.key} className={current ? 'current' : ''}>
                      <span className={`dot ${done ? 'done' : ''} ${current ? 'current' : ''}`} />
                      {step.label}
                    </li>
                  )
                })}
              </ol>
            )}
            {pickup && <p className="muted">Pick-up: {pickup.name}, {pickup.hours}</p>}
            <hr className="line" />
          </article>
        )
      })}
    </PageCard>
  )
}
