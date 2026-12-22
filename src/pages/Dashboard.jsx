import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import ItemCard from '../components/ItemCard'
import PageBand from '../components/PageBand'
import { SkeletonCards } from '../components/Skeleton'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { ITEM_FIELDS } from '../lib/format'
import { hidesPhoto, signedPhotoMap } from '../lib/photos'
import { upcomingSlots } from '../lib/hours'
import { formatHolidayWhen } from '../lib/holidays'
import { slotOptions } from '../lib/officeHours'
import { useHolidays } from '../holidayContext'
import { HolidayFallback } from '../components/OfficeStatus'

function stepIndex(status) {
  if (status === 'rejected') return -1
  if (status === 'collected') return 3
  if (status === 'approved') return 2
  return 1
}

export default function Dashboard() {
  const auth = useAuth()
  const { t, lang } = useI18n()
  const holidays = useHolidays()
  const location = useLocation()
  const [found, setFound] = useState([])
  const [lost, setLost] = useState([])
  const [claims, setClaims] = useState([])
  const [photos, setPhotos] = useState({})
  const [matches, setMatches] = useState({})
  const [bookings, setBookings] = useState({})
  const [slot, setSlot] = useState({})
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)

  async function load(userId) {
    const [foundResult, lostResult, claimResult, bookingResult] = await Promise.all([
      supabase.from('items').select(ITEM_FIELDS).eq('posted_by', userId).eq('kind', 'found').eq('is_demo', false).order('created_at', { ascending: false }),
      supabase.from('items').select(ITEM_FIELDS).eq('posted_by', userId).eq('kind', 'lost').eq('is_demo', false).order('created_at', { ascending: false }),
      supabase.from('claims').select(`id, status, created_at, review_note, items (${ITEM_FIELDS})`).eq('user_id', userId).order('created_at', { ascending: false }),
      supabase.from('pickup_bookings').select('id, claim_id, starts_at').eq('user_id', userId),
    ])
    const foundRows = foundResult.data || []
    const lostRows = lostResult.data || []
    const claimRows = claimResult.data || []
    const bookingMap = {}
    for (const row of bookingResult.data || []) bookingMap[row.claim_id] = row
    const claimItems = claimRows.map((claim) => claim.items).filter((item) => item && !item.is_demo)
    const paths = [...foundRows, ...lostRows, ...claimItems].filter((item) => !hidesPhoto(item)).map((item) => item.photo_path)
    const matchMap = {}
    await Promise.all(lostRows.map(async (item) => {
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

  if (auth.loading) {
    return (
      <>
        <PageBand title={t('dashboard')} intro={t('dashboardIntro')} />
        <div className="wrap section"><SkeletonCards count={4} /></div>
      </>
    )
  }
  if (!auth.session) return <Navigate to="/login" replace state={{ next: location.pathname }} />

  function bookingOptions(office) {
    if (!office) return []
    return upcomingSlots(office.hours_weekly, 7, {
      ...slotOptions(office.name),
      holidayOn: holidays.status === 'ok' ? holidays.holidayOn : () => null,
      labelHoliday: (entry) => formatHolidayWhen(holidays.entry(entry.date, lang) || entry, lang),
    })
  }

  async function book(claim) {
    setError('')
    const chosen = slot[claim.id]
    if (!chosen || chosen.startsWith('closed:')) return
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
        {!ready ? <SkeletonCards count={4} /> : (
          <>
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
              <h2>{t('myLost')} ({lost.length})</h2>
              {lost.length === 0 ? (
                <p className="dash-empty">{t('emptyLost')} <Link to="/report?kind=lost">{t('emptyLostLink')}</Link></p>
              ) : (
                <div className="found-grid">
                  {lost.map((item) => (
                    <ItemCard key={item.id} item={item} photoUrl={photos[item.photo_path]} note={matchNote(item)} />
                  ))}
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
                    const options = claim.status === 'approved' && claim.items.drop_off_points && holidays.status !== 'loading'
                      ? bookingOptions(claim.items.drop_off_points)
                      : []
                    const picked = options.find((option) => option.value === slot[claim.id])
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
                            {claim.status === 'approved' && !bookings[claim.id] && (
                              <div className="stack">
                                {holidays.status === 'loading' ? <p>{t('checkingHours')}</p> : (
                                  <label>{t('bookPickup')}
                                    <select value={slot[claim.id] || ''} onChange={(event) => setSlot({ ...slot, [claim.id]: event.target.value })}>
                                      <option value="">{t('chooseTime')}</option>
                                      {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                                    </select>
                                  </label>
                                )}
                                <HolidayFallback />
                                {holidays.status !== 'loading' && options.length === 0 && <p className="empty">{t('noSlots')}</p>}
                                {picked?.closed && <p className="warn-note">{t('closedOnHoliday').replace('{name}', picked.holidayName)}</p>}
                                <button className="btn" type="button" disabled={!slot[claim.id] || picked?.closed} onClick={() => book(claim)}>{t('saveBooking')}</button>
                              </div>
                            )}
                            {bookings[claim.id] && <p>{t('bookedFor')} {new Date(bookings[claim.id].starts_at).toLocaleString()}</p>}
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
