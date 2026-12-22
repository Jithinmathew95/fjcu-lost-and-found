import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useI18n } from '../../i18n'
import { supabase } from '../../lib/supabase'
import { hidesPhoto, signedPhotoMap } from '../../lib/photos'

export default function ClaimsQueue() {
  const { t } = useI18n()
  const [params] = useSearchParams()
  const pendingOld = params.get('alert') === 'pending2'
  const [claims, setClaims] = useState([])
  const [photos, setPhotos] = useState({})
  const [notes, setNotes] = useState({})
  const [error, setError] = useState('')

  async function load() {
    const { data, error: loadError } = await supabase.from('claims').select('id, proof, status, user_id, created_at, items(id, title, photo_path, categories(slug)), profiles!claims_user_id_fkey(name)').eq('status', 'pending').order('created_at')
    if (loadError) throw loadError
    const cutoff = Date.now() - 2 * 86400000
    const rows = (data || []).filter((claim) => !pendingOld || Date.parse(claim.created_at) < cutoff)
    setClaims(rows)
    const paths = rows.filter((claim) => claim.items && !hidesPhoto(claim.items)).map((claim) => claim.items.photo_path)
    setPhotos(await signedPhotoMap(paths))
  }

  useEffect(() => {
    load().catch((err) => setError(err.message))
    const channel = supabase.channel('claim-queue').on('postgres_changes', { event: '*', schema: 'public', table: 'claims' }, () => load()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [pendingOld])

  async function act(id, name) {
    setError('')
    const { error: rpcError } = await supabase.rpc(name, { p_claim_id: id, p_note: notes[id] || null })
    if (rpcError) setError(rpcError.message)
    else load()
  }

  return (
    <div>
      <h1>{t('claimsQueue')}</h1>
      {pendingOld && <p className="muted">{t('dashAlertClaims')}</p>}
      {error && <p className="error">{error}</p>}
      {claims.length === 0 && <p className="empty">{t('noItems')}</p>}
      {claims.map((claim) => (
        <article className="panel" key={claim.id}>
          <div className="item-title-row">
            {photos[claim.items?.photo_path] && <img src={photos[claim.items.photo_path]} alt="" width="96" />}
            <div>
              <h2><Link to={`/items/${claim.items?.id}`}>{claim.items?.title}</Link></h2>
              <p>{claim.profiles?.name}</p>
              <p>{claim.proof}</p>
            </div>
          </div>
          <input placeholder={t('noteToStudent')} value={notes[claim.id] || ''} onChange={(event) => setNotes({ ...notes, [claim.id]: event.target.value })} />
          <div className="row-actions">
            <button className="pill pill-approve" type="button" onClick={() => act(claim.id, 'approve_claim')}>{t('approve')}</button>
            <button className="pill pill-reject" type="button" onClick={() => act(claim.id, 'reject_claim')}>{t('reject')}</button>
          </div>
        </article>
      ))}
    </div>
  )
}
