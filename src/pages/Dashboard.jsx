import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import ItemCard from '../components/ItemCard'
import PageBand from '../components/PageBand'
import CloseLostReport from '../components/CloseLostReport'
import PickupBooker from '../components/PickupBooker'
import { SkeletonCards } from '../components/Skeleton'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { ITEM_FIELDS, closeReasonLabel, formatTaipeiDate } from '../lib/format'
import { hidesPhoto, signedPhotoMap } from '../lib/photos'

function stepIndex(status) {
  if (status === 'rejected') return -1
  if (status === 'collected') return 3
  if (status === 'approved') return 2
  return 1
}

export default function Dashboard() {
  const auth = useAuth()
  const { t, lang } = useI18n()
  const location = useLocation()
  const [params] = useSearchParams()
  const bookId = params.get('book')
  const [found, setFound] = useState([])
  const [lost, setLost] = useState([])
  const [claims, setClaims] = useState([])
  const [photos, setPhotos] = useState({})
  const [matches, setMatches] = useState({})
  const [bookings, setBookings] = useState({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [ready, setReady] = useState(false)

  async function load(userId) {
    const [foundResult, lostResult, claimResult, bookingResult] = await Promise.all([
      supabase.from('items').select(ITEM_FIELDS).eq('posted_by', userId).eq('kind', 'found').eq('is_demo', false).order('created_at', { ascending: false }),
      supabase.from('items').select(ITEM_FIELDS).eq('posted_by', userId).eq('kind', 'lost').eq('is_demo', false).order('created_at', { ascending: false }),
      supabase.from('claims').select(`id, status, created_at, review_note, items (${ITEM_FIELDS})`).eq('user_id', userId).order('created_at', { ascending: false }),
      supabase.from('pickup_bookings').select('id, claim_id, starts_at, office_id').eq('user_id', userId),
    ])
    const foundRows = foundResult.data || []
    const lostRows = lostResult.data || []
    const claimRows = claimResult.data || []
    const bookingMap = {}
    for (const row of bookingResult.data || []) bookingMap[row.claim_id] = row
    const claimItems = claimRows.map((claim) => claim.items).filter((item) => item && !item.is_demo)
    const paths = [...foundRows, ...lostRows, ...claimItems].filter((item) => !hidesPhoto(item)).map((item) => item.photo_path)
    const matchMap = {}
    await Promise.all(lostRows.filter((item) => !item.archived_at).map(async (item) => {
      const { data } = await supabase.rpc('matching_item_ids', { p_item_id: item.id })
      matchMap[item.id] = (data || []).map((row) => (typeof row === 'object' ? row.matching_item_ids : row)).filter(Boolean)
    }))
    setFound(foundRows)
    setLost(lostRows)
    setClaims(claimRows)
    setBookings(bookingMap)
    setPhotos(await signedPhotoMap(paths))
    setMatches(matchMap)
    setReady(true)
  }

  useEffect(() => {
    if (!supabase || !auth.session) return undefined
    load(auth.session.user.id).catch((err) => {
      setError(err.message)
      setReady(true)
    })
    const channel = supabase.channel('dashboard').on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, () => load(auth.session.user.id)).on('postgres_changes', { event: '*', schema: 'public', table: 'claims' }, () => load(auth.session.user.id)).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [auth.session])

  useEffect(() => {
    if (!ready || !bookId) return
    document.getElementById(`book-${bookId}`)?.scrollIntoView({ block: 'start' })
  }, [ready, bookId])

  if (auth.loading) {
    return (
      <>
        <PageBand title={t('dashboard')} intro={t('dashboardIntro')} />
        <div className="wrap section"><SkeletonCards count={4} /></div>
      </>
    )
  }
  if (!auth.session) return <Navigate to="/login" replace state={{ next: `${location.pathname}${location.search}` }} />

  const steps = ['submitted', 'underReview', 'approved', 'collected']
  const approvedClaims = claims.filter((claim) => claim.status === 'approved' && claim.items && !claim.items.is_demo)
  const openLost = lost.filter((item) => !item.archived_at)
  const closedLost = lost.filter((item) => item.archived_at)

  function matchNote(item) {
    const count = (matches[item.id] || []).length
    if (count === 0) return <span className="match-line none">{t('noMatchesYet')}</span>
    const text = count === 1 ? t('matchCountOne') : t('matchCount').replace('{n}', String(count))
    return <span className="match-line">{text}</span>
  }

  return (
    <>
      <PageBand title={t('dashboard')} intro={t('dashboardIntro')} />
      <div className="wrap section">
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p className="saved-note" role="status">{notice}</p>}
        {!ready ? <SkeletonCards count={4} /> : (
          <>
            {approvedClaims.map((claim) => (
              <article className={`pickup-highlight${String(claim.id) === bookId ? ' is-target' : ''}`} key={`book-${claim.id}`} id={`book-${claim.id}`}>
                <h2>{t('claimedApprovedBook').replace('{item}', claim.items.title)}</h2>
                <PickupBooker claim={claim} booking={bookings[claim.id]} onSaved={() => load(auth.session.user.id)} />
              </article>
            ))}
            <section className="dash-section">
              <h2>{t('myFound')} ({found.length})</h2>
              {found.length === 0 ? (
                <p className="dash-empty">{t('emptyFound')} <Link to="/report?kind=found">{t('emptyFoundLink')}</Link></p>
              ) : (
                <div className="found-grid">
                  {found.map((item) => <ItemCard key={item.id} item={item} photoUrl={photos[item.photo_path]} />)}
                </div>
              )}
            </section>
            <section className="dash-section">
              <h2>{t('myLost')} ({openLost.length})</h2>
              {openLost.length === 0 ? (
                <p className="dash-empty">{t('emptyLost')} <Link to="/report?kind=lost">{t('emptyLostLink')}</Link></p>
              ) : (
                <div className="found-grid">
                  {openLost.map((item) => (
                    <ItemCard
                      key={item.id}
                      item={item}
                      photoUrl={photos[item.photo_path]}
                      note={matchNote(item)}
                      footer={(
                        <CloseLostReport
                          itemId={item.id}
                          onClosed={() => {
                            setNotice(t('reportClosed'))
                            load(auth.session.user.id)
                          }}
                        />
                      )}
                    />
                  ))}
                </div>
              )}
            </section>
            <section className="dash-section">
              <h2>{t('closedReports')} ({closedLost.length})</h2>
              {closedLost.length === 0 ? (
                <p className="dash-empty">{t('emptyClosed')}</p>
              ) : (
                <div className="found-grid">
                  {closedLost.map((item) => {
                    const reason = closeReasonLabel(item.close_reason, t)
                    return (
                      <ItemCard
                        key={item.id}
                        item={item}
                        photoUrl={photos[item.photo_path]}
                        footer={(
                          <p className="muted">
                            {t('closedOn').replace('{date}', formatTaipeiDate(item.archived_at, lang))}
                            {reason ? ` · ${reason}` : ''}
                          </p>
                        )}
                      />
                    )
                  })}
                </div>
              )}
            </section>
            <section className="dash-section">
              <h2>{t('myClaims')} ({claims.length})</h2>
              {claims.length === 0 ? (
                <p className="dash-empty">{t('emptyClaims')} <Link to="/found">{t('emptyClaimsLink')}</Link></p>
              ) : (
                <div className="found-grid">
                  {claims.map((claim) => {
                    if (!claim.items || claim.items.is_demo) return <p className="dash-empty" key={claim.id}>{t('noItems')}</p>
                    const current = stepIndex(claim.status)
                    return (
                      <ItemCard
                        key={claim.id}
                        item={claim.items}
                        photoUrl={photos[claim.items.photo_path]}
                        status={claim.status}
                        footer={(
                          <>
                            {claim.status === 'rejected' ? <p className="muted">{t('notApproved')}</p> : (
                              <div className="stepper">
                                {steps.map((key, index) => <span key={key} className={index <= current ? 'done' : ''}>{t(key)}</span>)}
                              </div>
                            )}
                            {claim.review_note && <p className="muted">{claim.review_note}</p>}
                            {claim.status === 'approved' && (
                              <p><a href={`#book-${claim.id}`}>{bookings[claim.id] ? t('bookedFor') : t('bookNow')}</a></p>
                            )}
                          </>
                        )}
                      />
                    )
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </>
  )
}
