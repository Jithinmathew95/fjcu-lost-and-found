import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import ItemCard from '../components/ItemCard'
import { SkeletonCards } from '../components/Skeleton'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { ITEM_FIELDS } from '../lib/format'
import { hidesPhoto, signedPhotoMap } from '../lib/photos'
import { upcomingSlots } from '../lib/hours'

function stepIndex(status) {
  if (status === 'rejected') return -1
  if (status === 'collected') return 3
  if (status === 'approved') return 2
  return 1
}

export default function Dashboard() {
  const auth = useAuth()
  const { t } = useI18n()
  const location = useLocation()
  const [found, setFound] = useState([])
  const [lost, setLost] = useState([])
  const [claims, setClaims] = useState([])
  const [photos, setPhotos] = useState({})
  const [matches, setMatches] = useState({})
  const [bookings, setBookings] = useState({})
  const [slot, setSlot] = useState({})
  const [error, setError] = useState('')

  async function load(userId) {
    const [foundResult, lostResult, claimResult, bookingResult] = await Promise.all([
      supabase.from('items').select(ITEM_FIELDS).eq('posted_by', userId).eq('kind', 'found').order('created_at', { ascending: false }),
      supabase.from('items').select(ITEM_FIELDS).eq('posted_by', userId).eq('kind', 'lost').order('created_at', { ascending: false }),
      supabase.from('claims').select(`id, status, created_at, review_note, items (${ITEM_FIELDS})`).eq('user_id', userId).order('created_at', { ascending: false }),
      supabase.from('pickup_bookings').select('id, claim_id, starts_at').eq('user_id', userId),
    ])
    const foundRows = foundResult.data || []
    const lostRows = lostResult.data || []
    setFound(foundRows)
    setLost(lostRows)
    setClaims(claimResult.data || [])
    const bookingMap = {}
    for (const row of bookingResult.data || []) bookingMap[row.claim_id] = row
    setBookings(bookingMap)
    const paths = [...foundRows, ...lostRows].filter((item) => !hidesPhoto(item)).map((item) => item.photo_path)
    setPhotos(await signedPhotoMap(paths))
    const matchMap = {}
    await Promise.all(lostRows.map(async (item) => {
      const { data } = await supabase.rpc('matching_item_ids', { p_item_id: item.id })
      matchMap[item.id] = (data || []).map((row) => (typeof row === 'object' ? row.matching_item_ids : row)).filter(Boolean)
    }))
    setMatches(matchMap)
  }

  useEffect(() => {
    if (!supabase || !auth.session) return undefined
    load(auth.session.user.id).catch((err) => setError(err.message))
    const channel = supabase.channel('dashboard').on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, () => load(auth.session.user.id)).on('postgres_changes', { event: '*', schema: 'public', table: 'claims' }, () => load(auth.session.user.id)).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [auth.session])

  if (auth.loading) return <div className="wrap section"><SkeletonCards count={3} /></div>
  if (!auth.session) return <Navigate to="/login" replace state={{ next: location.pathname }} />

  async function book(claim) {
    setError('')
    const chosen = slot[claim.id]
    if (!chosen) return
    const { error: insertError } = await supabase.from('pickup_bookings').insert({
      claim_id: claim.id,
      item_id: claim.items.id,
      office_id: claim.items.drop_off_id,
      user_id: auth.session.user.id,
      starts_at: chosen,
    })
    if (insertError) setError(insertError.message)
    else load(auth.session.user.id)
  }

  const steps = ['submitted', 'underReview', 'approved', 'collected']

  return (
    <div className="wrap section">
      <h1>{t('dashboard')}</h1>
      {error && <p className="error">{error}</p>}
      <h2>{t('myFound')}</h2>
      <div className="card-grid">{found.map((item) => <ItemCard key={item.id} item={item} photoUrl={photos[item.photo_path]} />)}</div>
      {found.length === 0 && <p className="empty">{t('noItems')}</p>}
      <h2>{t('myLost')}</h2>
      {lost.map((item) => (
        <article className="panel" key={item.id}>
          <ItemCard item={item} photoUrl={photos[item.photo_path]} layout="list" />
          <p>{t('matches')}</p>
          {(matches[item.id] || []).length === 0 && <p className="empty">{t('noMatches')}</p>}
          {(matches[item.id] || []).map((matchId) => <p key={matchId}><Link to={`/items/${matchId}`}>{t('foundItems')} #{matchId}</Link></p>)}
        </article>
      ))}
      <h2>{t('myClaims')}</h2>
      {claims.map((claim) => {
        const current = stepIndex(claim.status)
        const options = claim.status === 'approved' && claim.items?.drop_off_points ? upcomingSlots(claim.items.drop_off_points.hours_weekly) : []
        return (
          <article className="panel" key={claim.id}>
            <p><Link to={`/items/${claim.items?.id}`}>{claim.items?.title}</Link> <StatusBadge status={claim.status === 'rejected' ? 'returned' : claim.items?.status} /></p>
            {claim.status === 'rejected' ? <p>{t('notApproved')}</p> : (
              <div className="stepper">
                {steps.map((key, index) => <span key={key} className={index <= current ? 'done' : ''}>{t(key)}</span>)}
              </div>
            )}
            {claim.review_note && <p className="muted">{claim.review_note}</p>}
            {claim.status === 'approved' && !bookings[claim.id] && (
              <div className="stack">
                <label>{t('bookPickup')}
                  <select value={slot[claim.id] || ''} onChange={(event) => setSlot({ ...slot, [claim.id]: event.target.value })}>
                    <option value="">{t('chooseTime')}</option>
                    {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>
                {options.length === 0 && <p className="empty">{t('noSlots')}</p>}
                <button className="btn" type="button" onClick={() => book(claim)}>{t('saveBooking')}</button>
              </div>
            )}
            {bookings[claim.id] && <p>{t('bookedFor')} {new Date(bookings[claim.id].starts_at).toLocaleString()}</p>}
          </article>
        )
      })}
    </div>
  )
}
