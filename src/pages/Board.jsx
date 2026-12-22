import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ItemCard from '../components/ItemCard'
import PageBand from '../components/PageBand'
import { SkeletonCards } from '../components/Skeleton'
import { useI18n } from '../i18n'
import { usePageTitle } from '../lib/usePageTitle'
import { supabase } from '../lib/supabase'
import { ITEM_FIELDS, PAGE_SIZE, localizedName } from '../lib/format'
import { hidesPhoto, signedPhotoMap } from '../lib/photos'

export default function Board({ kind }) {
  const { t, lang } = useI18n()
  const [params, setParams] = useSearchParams()
  const [categories, setCategories] = useState([])
  const [places, setPlaces] = useState([])
  const [items, setItems] = useState([])
  const [photos, setPhotos] = useState({})
  const [count, setCount] = useState(0)
  const [ready, setReady] = useState(false)
  const [tick, setTick] = useState(0)
  const pageTitle = kind === 'found' ? t('foundItems') : t('lostReports')
  usePageTitle(pageTitle)
  const page = Number(params.get('page') || 1)
  const view = params.get('view') === 'list' ? 'list' : 'grid'

  function setParam(key, value) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next)
  }

  useEffect(() => {
    if (!supabase) return
    supabase.from('categories').select('id, name, name_zh').order('sort_order').then(({ data }) => setCategories(data || []))
    supabase.from('places').select('id, name, name_zh').order('sort_order').then(({ data }) => setPlaces(data || []))
  }, [])

  useEffect(() => {
    if (!supabase) return
    let query = supabase
      .from('items')
      .select(ITEM_FIELDS, { count: 'exact' })
      .eq('kind', kind)
      .eq('is_demo', false)
      .is('archived_at', null)
      .order('created_at', { ascending: params.get('sort') === 'oldest' })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
    const q = params.get('q')
    const category = params.get('category')
    const place = params.get('place')
    const status = params.get('status')
    const from = params.get('from')
    const to = params.get('to')
    if (q) query = query.ilike('title', `%${q}%`)
    if (category) query = query.eq('category_id', category)
    if (place) query = query.eq('place_id', place)
    if (status) query = query.eq('status', status)
    if (from) query = query.gte('happened_on', from)
    if (to) query = query.lte('happened_on', to)
    let active = true
    setReady(false)
    query.then(async ({ data, count: total }) => {
      if (!active) return
      const rows = data || []
      setItems(rows)
      setCount(total || 0)
      setPhotos(await signedPhotoMap(rows.filter((item) => !hidesPhoto(item)).map((item) => item.photo_path)))
      setReady(true)
    })
    const channel = supabase.channel(`board-${kind}`).on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, () => {
      if (active) setTick((value) => value + 1)
    }).subscribe()
    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [kind, params, page, tick])

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE))

  function clearFilters() {
    const next = new URLSearchParams(params)
    for (const key of ['q', 'category', 'place', 'from', 'to', 'status', 'page']) next.delete(key)
    setParams(next)
  }

  return (
    <>
    <PageBand title={pageTitle} intro={kind === 'found' ? t('foundIntro') : t('lostIntro')} />
    <div className="wrap layout">
      <aside className="filters">
        <h2>{t('filters')}</h2>
        <label className="field">
          <span>{t('searchLabel')}</span>
          <input placeholder={t('search')} value={params.get('q') || ''} onChange={(event) => setParam('q', event.target.value)} />
        </label>
        <label className="field">
          <span>{t('category')}</span>
          <select value={params.get('category') || ''} onChange={(event) => setParam('category', event.target.value)}>
            <option value="">{t('any')}</option>
            {categories.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{t('place')}</span>
          <select value={params.get('place') || ''} onChange={(event) => setParam('place', event.target.value)}>
            <option value="">{t('any')}</option>
            {places.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}
          </select>
        </label>
        <div className="date-pair">
          <label className="field">
            <span>{t('dateFrom')}</span>
            <input type="date" value={params.get('from') || ''} onChange={(event) => setParam('from', event.target.value)} />
          </label>
          <label className="field">
            <span>{t('dateTo')}</span>
            <input type="date" value={params.get('to') || ''} onChange={(event) => setParam('to', event.target.value)} />
          </label>
        </div>
        <label className="field">
          <span>{t('status')}</span>
          <select value={params.get('status') || ''} onChange={(event) => setParam('status', event.target.value)}>
            <option value="">{t('any')}</option>
            <option value="open">{t('statusOpen')}</option>
            <option value="claimed">{t('statusClaimed')}</option>
            <option value="returned">{t('statusReturned')}</option>
          </select>
        </label>
        <button className="text-link" type="button" onClick={clearFilters}>{t('clearFilters')}</button>
      </aside>
      <section>
        <div className="board-toolbar">
          <div className="row-actions">
            <select aria-label={t('sort')} value={params.get('sort') || 'newest'} onChange={(event) => setParam('sort', event.target.value)}>
              <option value="newest">{t('newest')}</option>
              <option value="oldest">{t('oldest')}</option>
            </select>
            <button className="ghost" type="button" onClick={() => setParam('view', view === 'grid' ? 'list' : 'grid')}>
              {view === 'grid' ? t('list') : t('grid')}
            </button>
          </div>
        </div>
        {!ready && <SkeletonCards count={6} className={view === 'grid' ? 'card-grid' : 'stack'} />}
        {ready && (
          <div className={view === 'grid' ? 'card-grid' : 'stack'}>
            {items.map((item) => <ItemCard key={item.id} item={item} photoUrl={photos[item.photo_path]} layout={view} />)}
          </div>
        )}
        {ready && items.length === 0 && <p className="empty">{t('noItems')}</p>}
        <div className="pager">
          <button className="ghost" type="button" disabled={page <= 1} onClick={() => setParam('page', String(page - 1))}>{t('previous')}</button>
          <span>{t('page')} {page} / {pages}</span>
          <button className="ghost" type="button" disabled={page >= pages} onClick={() => setParam('page', String(page + 1))}>{t('next')}</button>
        </div>
        {kind === 'found' && (
          <article className="panel police-hint">
            <h2>{t('policeFoundCard')}</h2>
            <p>{t('policeFoundText')}</p>
            <Link className="btn" to="/police-notices">{t('policeFoundButton')}</Link>
          </article>
        )}
      </section>
    </div>
    </>
  )
}
