import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import PageCard from '../components/PageCard'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../auth'
import { supabase } from '../lib/supabase'
import { ITEM_FIELDS } from '../lib/format'
import { hidesPhoto, signedPhotoMap } from '../lib/photos'

export default function Claim() {
  const { id } = useParams()
  const auth = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [item, setItem] = useState(null)
  const [photoUrl, setPhotoUrl] = useState('')
  const [proof, setProof] = useState('')
  const [showId, setShowId] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.from('items').select(ITEM_FIELDS).eq('id', id).maybeSingle().then(async ({ data, error: loadError }) => {
      if (!active) return
      if (loadError) setError(loadError.message)
      setItem(data)
      if (data && !hidesPhoto(data) && data.photo_path) {
        const map = await signedPhotoMap([data.photo_path])
        if (active) setPhotoUrl(map[data.photo_path] || '')
      }
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [id])

  if (auth.loading || loading) return <PageCard title="Claim this item"><p className="empty">Loading…</p></PageCard>
  if (!auth.session) return <Navigate to="/login" replace state={{ next: location.pathname }} />
  if (!item) return <PageCard title="Claim this item"><p className="empty">This item is not on the board.</p></PageCard>

  const closed = item.kind !== 'found' || item.status !== 'open' || item.posted_by === auth.session.user.id

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    if (!proof.trim()) {
      setError('Describe something only the owner would know.')
      return
    }
    if (!showId) {
      setError('Confirm that you will show your student ID at pickup.')
      return
    }
    setSaving(true)
    const { error: insertError } = await supabase.from('claims').insert({
      item_id: item.id,
      user_id: auth.session.user.id,
      proof: proof.trim(),
      show_id_at_pickup: true,
      status: 'pending',
    })
    if (insertError) {
      setError(insertError.message.includes('duplicate') || insertError.code === '23505'
        ? 'You already have a claim for this item.'
        : insertError.message)
      setSaving(false)
      return
    }
    navigate('/claims')
  }

  return (
    <PageCard title="Claim this item">
      <div className="item-row">
        {hidesPhoto(item) || !photoUrl ? <span className="thumb placeholder" /> : <img className="thumb" src={photoUrl} alt="" />}
        <div className="grow">
          <h3><Link className="title-link" to={`/items/${item.id}`}>{item.title}</Link></h3>
          <p className="muted">{item.places?.name}</p>
        </div>
        <StatusBadge status={item.status} />
      </div>
      {closed ? (
        <p className="empty">This item cannot be claimed.</p>
      ) : (
        <form className="stack" onSubmit={onSubmit}>
          <label className="field">
            <span>Describe something only the owner would know</span>
            <input
              placeholder="e.g., a sticker on the handle"
              value={proof}
              onChange={(event) => setProof(event.target.value)}
            />
          </label>
          <label className="check">
            <input type="checkbox" checked={showId} onChange={(event) => setShowId(event.target.checked)} />
            <span>I will show my student ID at pickup</span>
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn" type="submit" disabled={saving}>{saving ? 'Sending…' : 'Submit claim'}</button>
        </form>
      )}
    </PageCard>
  )
}
