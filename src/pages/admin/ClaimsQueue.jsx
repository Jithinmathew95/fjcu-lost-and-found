import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import StatusBadge from '../../components/StatusBadge'
import { useI18n } from '../../i18n'
import { localizedName } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import { hidesPhoto, signedPhotoMap } from '../../lib/photos'
import { csvFilename, downloadCsv, formatTaipeiStamp } from '../../lib/csv'

export default function ClaimsQueue() {
  const { t, lang } = useI18n()
  const [params] = useSearchParams()
  const pendingOld = params.get('alert') === 'pending2'
  const [claims, setClaims] = useState([])
  const [photos, setPhotos] = useState({})
  const [notes, setNotes] = useState({})
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('pending')
  const [sort, setSort] = useState('newest')

  async function load() {
    const { data, error: loadError } = await supabase
      .from('claims')
      .select('id, proof, status, user_id, created_at, reviewed_at, show_id_at_pickup, items(id, title, photo_path, categories(slug), drop_off_points(name, name_zh))')
      .order('created_at', { ascending: false })
    if (loadError) throw loadError
    const cutoff = Date.now() - 2 * 86400000
    const loaded = (data || []).filter((claim) => !pendingOld || (claim.status === 'pending' && Date.parse(claim.created_at) < cutoff))
    const ids = loaded.map((claim) => claim.id)
    let names = {}
    if (ids.length) {
      const { data: nameRows, error: nameError } = await supabase.rpc('claimant_display_names', { p_claim_ids: ids })
      if (nameError) throw nameError
      names = Object.fromEntries((nameRows || []).map((row) => [String(row.claim_id), row.display_name || '']))
    }
    const rows = loaded.map((claim) => ({ ...claim, claimantName: names[String(claim.id)] || '' }))
    setClaims(rows)
    const paths = rows.filter((claim) => claim.items && !hidesPhoto(claim.items)).map((claim) => claim.items.photo_path)
    setPhotos(await signedPhotoMap(paths))
  }

  useEffect(() => {
    load().catch((err) => setError(err.message))
    const channel = supabase.channel('claim-queue').on('postgres_changes', { event: '*', schema: 'public', table: 'claims' }, () => load()).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [pendingOld])

  const shown = claims.filter((claim) => {
    if (status !== 'all' && claim.status !== status) return false
    const needle = q.trim().toLowerCase()
    if (!needle) return true
    const title = claim.items?.title || ''
    const name = claim.claimantName || ''
    return title.toLowerCase().includes(needle) || name.toLowerCase().includes(needle)
  }).sort((a, b) => {
    const diff = Date.parse(a.created_at) - Date.parse(b.created_at)
    return sort === 'oldest' ? diff : -diff
  })

  async function act(id, name) {
    setError('')
    const { error: rpcError } = await supabase.rpc(name, { p_claim_id: id, p_note: notes[id] || null })
    if (rpcError) setError(rpcError.message)
    else load()
  }

  function exportCsv() {
    const statusLabel = {
      pending: t('statusPending'),
      approved: t('approved'),
      rejected: t('statusRejected'),
      collected: t('collected'),
    }
    downloadCsv(
      csvFilename('claims'),
      [t('csvItem'), t('claimant'), t('status'), t('claimedAt'), t('reviewedAt')],
      shown.map((claim) => [
        claim.items?.title || '',
        claim.claimantName || '',
        statusLabel[claim.status] || claim.status,
        formatTaipeiStamp(claim.created_at),
        formatTaipeiStamp(claim.reviewed_at),
      ]),
    )
  }

  return (
    <div>
      <h1>{t('claimsQueue')}</h1>
      {pendingOld && <p className="muted">{t('dashAlertClaims')}</p>}
      {error && <p className="error">{error}</p>}
      <div className="office-toolbar">
        <label className="field">
          <span>{t('searchLabel')}</span>
          <input placeholder={t('searchClaims')} value={q} onChange={(event) => setQ(event.target.value)} />
        </label>
        <label className="field">
          <span>{t('status')}</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="pending">{t('statusPending')}</option>
            <option value="approved">{t('approved')}</option>
            <option value="rejected">{t('statusRejected')}</option>
            <option value="collected">{t('collected')}</option>
            <option value="all">{t('claimAll')}</option>
          </select>
        </label>
        <label className="field">
          <span>{t('sort')}</span>
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="newest">{t('newest')}</option>
            <option value="oldest">{t('oldest')}</option>
          </select>
        </label>
        <div className="toolbar-actions">
          <button className="ghost" type="button" onClick={exportCsv}>{t('exportCsv')}</button>
        </div>
      </div>
      {shown.length === 0 && <p className="empty">{t('noItems')}</p>}
      {shown.map((claim) => (
        <article className="claim-card" key={claim.id}>
          <div className="claim-card-main">
            {photos[claim.items?.photo_path] ? (
              <img className="claim-photo" src={photos[claim.items.photo_path]} alt="" />
            ) : (
              <div className="claim-photo claim-photo-empty" aria-hidden="true" />
            )}
            <div className="claim-details">
              <div className="item-title-row">
                <h2><Link to={`/items/${claim.items?.id}`}>{claim.items?.title}</Link></h2>
                <StatusBadge status={claim.status} />
              </div>
              <p>{t('office')}: {localizedName(claim.items?.drop_off_points, lang) || '—'}</p>
              <p>{t('claimant')}: {claim.claimantName || '—'}</p>
              <p>{t('claimedAt')}: {formatTaipeiStamp(claim.created_at)}</p>
              <blockquote className="claim-proof">{claim.proof}</blockquote>
              {claim.show_id_at_pickup && <p>{t('willShowId')}</p>}
            </div>
          </div>
          {claim.status === 'pending' && (
            <div className="claim-review">
              <label className="field">
                <span>{t('noteOptional')}</span>
                <textarea rows={3} value={notes[claim.id] || ''} onChange={(event) => setNotes({ ...notes, [claim.id]: event.target.value })} />
              </label>
              <div className="claim-actions">
                <button className="btn-approve" type="button" onClick={() => act(claim.id, 'approve_claim')}>{t('approve')}</button>
                <button className="btn-reject" type="button" onClick={() => act(claim.id, 'reject_claim')}>{t('reject')}</button>
              </div>
            </div>
          )}
        </article>
      ))}
    </div>
  )
}
