import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import StatusBadge from '../components/StatusBadge'
import { SkeletonLines } from '../components/Skeleton'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { ITEM_FIELDS, localizedName } from '../lib/format'
import { hidesPhoto, signedPhotoMap } from '../lib/photos'

export default function Claim() {
  const { id } = useParams()
  const auth = useAuth()
  const { t, lang } = useI18n()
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
    if (!supabase) return undefined
    let active = true
    supabase.from('items').select(ITEM_FIELDS).eq('id', id).maybeSingle().then(async ({ data }) => {
      if (!active) return
      const visible = data && !data.is_demo ? data : null
      setItem(visible)
      if (visible && !hidesPhoto(visible) && visible.photo_path) {
        const map = await signedPhotoMap([visible.photo_path])
        if (active) setPhotoUrl(map[visible.photo_path] || '')
      }
      setLoading(false)
    })
    return () => { active = false }
  }, [id])

  if (auth.loading || loading) return <div className="wrap section"><SkeletonLines count={4} /></div>
  if (!auth.session) return <Navigate to="/login" replace state={{ next: location.pathname }} />
  if (!item) return <div className="wrap section"><p className="empty">{t('notOnBoard')}</p></div>

  const closed = item.kind !== 'found' || item.status !== 'open' || item.posted_by === auth.session.user.id

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    if (!proof.trim()) {
      setError(t('proofLabel'))
      return
    }
    if (!showId) {
      setError(t('idCheck'))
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
      setError(insertError.code === '23505' ? t('alreadyClaimed') : insertError.message)
      setSaving(false)
      return
    }
    navigate('/dashboard')
  }

  return (
    <div className="wrap section">
    <section className="panel narrow">
      <h1>{t('claim')}</h1>
      <p><Link to={`/items/${item.id}`}>{item.title}</Link> · {localizedName(item.places, lang)} <StatusBadge status={item.status} /></p>
      {photoUrl && <img src={photoUrl} alt="" />}
      {closed ? <p className="empty">{t('cannotClaim')}</p> : (
        <form className="stack" onSubmit={onSubmit}>
          <label className="field">
            <span>{t('proofLabel')}</span>
            <input placeholder={t('proofHint')} value={proof} onChange={(event) => setProof(event.target.value)} />
          </label>
          <label className="check">
            <input type="checkbox" checked={showId} onChange={(event) => setShowId(event.target.checked)} />
            <span className="check-copy">{t('idCheck')}</span>
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn" type="submit" disabled={saving}>{t('submitClaim')}</button>
        </form>
      )}
    </section>
    </div>
  )
}
