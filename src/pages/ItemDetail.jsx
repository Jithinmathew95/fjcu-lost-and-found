import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import MiniMap from '../components/MiniMap'
import StatusBadge from '../components/StatusBadge'
import ItemCard from '../components/ItemCard'
import CategoryIcon from '../components/CategoryIcon'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { ITEM_FIELDS, closeReasonLabel, formatTaipeiDate, formatWhen, localizedName, matchReason } from '../lib/format'
import { hidesPhoto, signedPhotoMap } from '../lib/photos'
import CloseLostReport from '../components/CloseLostReport'
import PickupBooker from '../components/PickupBooker'
import { HolidayFallback, HoursBadge, NextDayOff } from '../components/OfficeStatus'
import { localizedBuilding, localizedHours, localizedNote } from '../lib/campusText'
import { SkeletonLines } from '../components/Skeleton'
import { usePageTitle } from '../lib/usePageTitle'

export default function ItemDetail() {
  const { id } = useParams()
  const auth = useAuth()
  const { t, lang } = useI18n()
  const [item, setItem] = useState(null)
  const [photos, setPhotos] = useState([])
  const [active, setActive] = useState(0)
  const [similar, setSimilar] = useState([])
  const [similarPhotos, setSimilarPhotos] = useState({})
  const [matches, setMatches] = useState([])
  const [matchPhotos, setMatchPhotos] = useState({})
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const [myClaim, setMyClaim] = useState(null)
  const [myBooking, setMyBooking] = useState(null)
  const [closedNotice, setClosedNotice] = useState('')
  usePageTitle(item?.title || '')

  useEffect(() => {
    if (!copied) return undefined
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  useEffect(() => {
    if (!supabase) return undefined
    const channel = supabase.channel(`item-${id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, () => setTick((value) => value + 1)).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [id])

  useEffect(() => {
    if (!supabase) return undefined
    let alive = true
    async function load() {
      const { data } = await supabase.from('items').select(ITEM_FIELDS).eq('id', id).maybeSingle()
      if (!alive) return
      const itemRow = data && !data.is_demo ? data : null
      setItem(itemRow)
      setLoading(false)
      if (!itemRow) {
        setMyClaim(null)
        setMyBooking(null)
        return
      }
      const { data: extra } = await supabase.from('item_photos').select('photo_path, sort_order').eq('item_id', itemRow.id).order('sort_order')
      const paths = (extra || []).map((row) => row.photo_path)
      const all = paths.length ? paths : [itemRow.photo_path].filter(Boolean)
      const photoPaths = hidesPhoto(itemRow) ? [] : all
      const map = await signedPhotoMap(photoPaths)
      if (!alive) return
      setPhotos(photoPaths.map((path) => map[path]).filter(Boolean))
      const { data: ids } = await supabase.rpc('matching_item_ids', { p_item_id: itemRow.id })
      const matchIds = (ids || []).map((row) => (typeof row === 'object' ? row.matching_item_ids : row)).filter(Boolean)
      let matchRows = []
      if (matchIds.length) {
        const { data: matched } = await supabase.from('items').select(ITEM_FIELDS).in('id', matchIds).eq('is_demo', false)
        matchRows = matched || []
      }
      if (!alive) return
      setMatches(matchRows)
      setMatchPhotos(await signedPhotoMap(matchRows.filter((row) => !hidesPhoto(row)).map((row) => row.photo_path)))
      const skip = new Set(matchIds.map(Number))
      const { data: more } = await supabase.from('items').select(ITEM_FIELDS).eq('category_id', itemRow.category_id).eq('is_demo', false).is('archived_at', null).neq('id', itemRow.id).limit(16)
      const rows = (more || []).filter((row) => !skip.has(Number(row.id))).slice(0, 8)
      if (!alive) return
      setSimilar(rows)
      setSimilarPhotos(await signedPhotoMap(rows.filter((row) => !hidesPhoto(row)).map((row) => row.photo_path)))
      if (auth.session) {
        const { data: claimRow } = await supabase
          .from('claims')
          .select(`id, status, items (${ITEM_FIELDS})`)
          .eq('item_id', itemRow.id)
          .eq('user_id', auth.session.user.id)
          .eq('status', 'approved')
          .maybeSingle()
        if (!alive) return
        setMyClaim(claimRow || null)
        if (claimRow) {
          const { data: bookingRow } = await supabase.from('pickup_bookings').select('id, starts_at, office_id').eq('claim_id', claimRow.id).maybeSingle()
          if (alive) setMyBooking(bookingRow || null)
        } else {
          setMyBooking(null)
        }
      } else {
        setMyClaim(null)
        setMyBooking(null)
      }
    }
    load()
    return () => { alive = false }
  }, [id, tick, auth.session])

  if (loading) return <div className="wrap section"><SkeletonLines count={6} /></div>
  if (!item) return <div className="wrap section"><p className="empty">{t('notOnBoard')}</p></div>

  const place = item.places
  const pin = item.latitude && item.longitude
    ? { id: 'item', lat: item.latitude, lng: item.longitude, label: item.title }
    : place?.latitude && place.name !== 'Other'
      ? { id: 'place', lat: place.latitude, lng: place.longitude, label: localizedName(place, lang) }
      : null
  const canClaim = item.kind === 'found' && item.status === 'open' && item.posted_by !== auth.session?.user?.id
  const canClose = item.kind === 'lost' && !item.archived_at && item.posted_by === auth.session?.user?.id
  const closedReason = closeReasonLabel(item.close_reason, t)
  const held = item.drop_off_points

  async function share() {
    const url = window.location.href
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      const field = document.createElement('input')
      field.value = url
      field.setAttribute('readonly', '')
      field.style.position = 'fixed'
      field.style.left = '-9999px'
      document.body.appendChild(field)
      field.select()
      const copiedOk = document.execCommand('copy')
      field.remove()
      if (!copiedOk) return
    }
    setCopied(true)
  }

  return (
    <div className="wrap detail-page">
      <div className="detail-top">
        <div>
          <div className="photo-frame">
            {photos[active] ? <img src={photos[active]} alt={item.title} /> : <CategoryIcon slug={item.categories?.slug} />}
          </div>
          {photos.length > 1 && (
            <div className="thumbs">
              {photos.map((url, index) => (
                <button className={index === active ? 'active' : ''} type="button" key={url} onClick={() => setActive(index)}>
                  <img src={url} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="detail-side">
          <div className="item-title-row"><h1>{item.title}</h1><StatusBadge status={item.status} /></div>
          <p className="detail-meta">
            <span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.2" /></svg>
              {item.kind === 'found' ? t('foundAt') : t('lostAt')} {localizedName(place, lang)}
            </span>
            <span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M5 5h14v15H5z M8 3v4 M16 3v4 M5 9h14" /></svg>
              {formatWhen(item.happened_on, lang)}
            </span>
            <span>
              <CategoryIcon slug={item.categories?.slug} />
              {localizedName(item.categories, lang)}
            </span>
          </p>
          {held && (
            <article className="office-card">
              <HoursBadge office={held} />
              <h3>{t('heldAt')}</h3>
              <p>{localizedName(held, lang)}</p>
              <p>{localizedBuilding(held.building, lang)} · {held.room}</p>
              <p>{localizedHours(held.hours, lang)}</p>
              <p>{held.phone}</p>
              {held.note && <p className="muted">{localizedNote(held.note, lang)}</p>}
              <NextDayOff office={held} />
              <HolidayFallback />
            </article>
          )}
          {item.kind === 'lost' && (
            <article className="panel">
              <h2><Link to="/police-notices">{t('policeTitle')}</Link></h2>
              <p>{t('policeLostText')}</p>
            </article>
          )}
          {pin ? <MiniMap markers={[pin]} height={180} /> : <p className="muted">{t('mapMissing')}</p>}
          {myClaim && (
            <article className="pickup-highlight">
              <h2>{t('claimedApprovedBook').replace('{item}', item.title)}</h2>
              <PickupBooker
                claim={myClaim}
                booking={myBooking}
                onSaved={() => setTick((value) => value + 1)}
              />
            </article>
          )}
          {canClaim && (
            <Link className="btn" to={auth.session ? `/items/${item.id}/claim` : '/login'} state={{ next: `/items/${item.id}/claim` }}>{t('claim')}</Link>
          )}
          {closedNotice && <p className="saved-note" role="status">{closedNotice}</p>}
          {item.kind === 'lost' && item.archived_at && item.posted_by === auth.session?.user?.id && (
            <p className="muted">
              {t('closedOn').replace('{date}', formatTaipeiDate(item.archived_at, lang))}
              {closedReason ? ` · ${closedReason}` : ''}
            </p>
          )}
          {canClose && (
            <CloseLostReport
              itemId={item.id}
              onClosed={() => {
                setClosedNotice(t('reportClosed'))
                setTick((value) => value + 1)
              }}
            />
          )}
          <button className="ghost" type="button" onClick={share}>{copied ? t('copied') : t('share')}</button>
        </div>
      </div>
      {matches.length === 0 ? <p className="empty">{t('noMatches')}</p> : (
        <section>
          <h2>{t('matches')}</h2>
          <div className="related-grid">
            {matches.map((row) => (
              <ItemCard
                key={row.id}
                item={row}
                photoUrl={matchPhotos[row.photo_path]}
                label={t('matchOne')}
                reason={matchReason(item, row, t)}
              />
            ))}
          </div>
        </section>
      )}
      {similar.length === 0 ? <p className="empty">{t('noSimilar')}</p> : (
        <section>
          <h2>{t('similar')}</h2>
          <div className="related-grid">
            {similar.map((row) => <ItemCard key={row.id} item={row} photoUrl={similarPhotos[row.photo_path]} parts />)}
          </div>
        </section>
      )}
    </div>
  )
}
