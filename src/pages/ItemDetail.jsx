import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import PageCard from '../components/PageCard'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../auth'
import { supabase } from '../lib/supabase'
import { ITEM_FIELDS, formatWhen } from '../lib/format'
import { hidesPhoto, signedPhotoMap } from '../lib/photos'

export default function ItemDetail() {
  const { id } = useParams()
  const auth = useAuth()
  const [item, setItem] = useState(null)
  const [photoUrl, setPhotoUrl] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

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

  const title = 'Item detail'
  if (loading) return <PageCard title={title}><p className="empty">Loading…</p></PageCard>
  if (!item) return <PageCard title={title}><p className="empty">This item is not on the board.</p></PageCard>

  const hidden = hidesPhoto(item)
  const placeLine = `${item.kind === 'found' ? 'Found at' : 'Lost at'} ${item.places?.name} · ${formatWhen(item.happened_on)}`
  const canClaim = item.kind === 'found' && item.status === 'open' && item.posted_by !== auth.session?.user?.id
  const held = item.drop_off_points

  return (
    <PageCard title={title}>
      {error && <p className="error">{error}</p>}
      <div className="photo-well">
        {hidden || !photoUrl ? (hidden ? 'Photo hidden' : '[Item photo]') : <img src={photoUrl} alt={item.title} />}
      </div>
      <div className="detail-head">
        <h2>{item.title}</h2>
        <StatusBadge status={item.status} />
      </div>
      <p className="muted">{placeLine}</p>
      {held && (
        <>
          <p className="muted">Held at: {held.name}</p>
          <p className="muted">{held.building}, {held.room} · {held.hours} · {held.phone}</p>
          {held.note && <p className="muted">{held.note}</p>}
        </>
      )}
      {item.categories?.name && <p className="muted">{item.categories.name}</p>}
      {canClaim && (
        <Link className="btn" to={auth.session ? `/items/${item.id}/claim` : '/login'} state={{ next: `/items/${item.id}/claim` }}>
          Claim this item
        </Link>
      )}
    </PageCard>
  )
}
