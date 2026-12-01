import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import CategoryIcon from '../components/CategoryIcon'
import ItemCard from '../components/ItemCard'
import SectionHead from '../components/SectionHead'
import { SkeletonCards } from '../components/Skeleton'
import { useI18n } from '../i18n'
import { usePageTitle } from '../lib/usePageTitle'
import { supabase } from '../lib/supabase'
import { ITEM_FIELDS, formatFullDate, localizedName } from '../lib/format'
import { hidesPhoto, signedPhotoMap } from '../lib/photos'
import { isOpenNow } from '../lib/hours'
import { localizedBuilding, localizedHours } from '../lib/campusText'

const STEP_ICONS = [
  'M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm8 2l-4.2-4.2',
  'M7 4h8l4 4v12H7z M11 12h6 M11 16h4',
  'M4 10l8-6 8 6v9H4z M10 19v-5h4v5',
]

export default function Home() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  usePageTitle(t('home'))
  const [query, setQuery] = useState('')
  const [stats, setStats] = useState(null)
  const [items, setItems] = useState([])
  const [photos, setPhotos] = useState({})
  const [categories, setCategories] = useState([])
  const [counts, setCounts] = useState({})
  const [offices, setOffices] = useState([])
  const [notices, setNotices] = useState([])
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!supabase) return
    let active = true
    Promise.all([
      supabase.rpc('board_stats'),
      supabase.from('categories').select('id, name, name_zh, slug').order('sort_order'),
      supabase.from('drop_off_points').select('id, name, name_zh, building, hours, hours_weekly, phone').order('sort_order'),
      supabase.from('notices').select('id, title_en, title_zh, body_en, body_zh, created_at').eq('published', true).order('created_at', { ascending: false }).limit(3),
      supabase.from('items').select(ITEM_FIELDS).eq('kind', 'found').order('created_at', { ascending: false }).limit(8),
      supabase.from('items').select('category_id').eq('status', 'open'),
    ]).then(async ([statsRes, categoryRes, officeRes, noticeRes, itemRes, countRes]) => {
      if (!active) return
      const rows = itemRes.data || []
      setStats(statsRes.data)
      setCategories(categoryRes.data || [])
      setOffices(officeRes.data || [])
      setNotices(noticeRes.data || [])
      setItems(rows)
      const tally = {}
      for (const row of countRes.data || []) tally[row.category_id] = (tally[row.category_id] || 0) + 1
      setCounts(tally)
      setPhotos(await signedPhotoMap(rows.filter((item) => !hidesPhoto(item)).map((item) => item.photo_path)))
      setReady(true)
    })
    return () => { active = false }
  }, [])

  const numbers = [
    [stats?.waiting ?? '–', t('waiting')],
    [stats?.returned_this_month ?? '–', t('returnedMonth')],
    [stats?.avg_days_to_return ?? '–', t('avgDays')],
    [stats?.offices ?? '–', t('officeCount')],
  ]

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div className="hero-card">
            <p className="kicker">{t('siteName')}</p>
            <h1>{t('heroTitle')}</h1>
            <p>{t('heroText')}</p>
            <form className="search-line" onSubmit={(event) => { event.preventDefault(); navigate(`/found?q=${encodeURIComponent(query)}`) }}>
              <input aria-label={t('search')} placeholder={t('search')} value={query} onChange={(event) => setQuery(event.target.value)} />
              <button className="btn" type="submit">{t('search')}</button>
            </form>
            <div className="hero-actions">
              <Link className="btn" to="/report?kind=lost">{t('iLost')}</Link>
              <Link className="ghost" to="/report?kind=found">{t('iFound')}</Link>
            </div>
          </div>
        </div>
      </section>
      <section className="stat-strip">
        <div className="wrap hero-actions">
          {numbers.map(([value, label]) => (
            <article key={label}><strong>{value}</strong><span>{label}</span></article>
          ))}
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <SectionHead kicker={t('recentLabel')} title={t('recent')} to="/found" linkLabel={t('viewAll')} />
          {ready ? (
            <>
              <div className="found-grid">
                {items.map((item) => <ItemCard key={item.id} item={item} photoUrl={photos[item.photo_path]} />)}
              </div>
              {items.length === 0 && <p className="empty">{t('noItems')}</p>}
            </>
          ) : <SkeletonCards count={8} className="found-grid" />}
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <SectionHead kicker={t('categoriesLabel')} title={t('categories')} />
          {ready ? (
            <div className="category-grid">
              {categories.map((category) => {
                const count = counts[category.id] || 0
                return (
                  <Link className="category-tile" key={category.id} to={`/found?category=${category.id}`}>
                    <span className="category-badge"><CategoryIcon slug={category.slug} /></span>
                    <strong>{localizedName(category, lang)}</strong>
                    <span className="muted">{count === 0 ? t('noneYet') : count === 1 ? t('itemCountOne') : t('itemCount').replace('{n}', String(count))}</span>
                  </Link>
                )
              })}
            </div>
          ) : <SkeletonCards count={10} className="category-grid" />}
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <SectionHead kicker={t('howLabel')} title={t('howTitle')} to="/how-it-works" linkLabel={t('viewAll')} />
          <div className="steps">
            {['step1', 'step2', 'step3'].map((key, index) => (
              <article className="step-card" key={key}>
                <span className="step-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#1b2838" strokeWidth="1.6" aria-hidden="true"><path d={STEP_ICONS[index]} /></svg>
                </span>
                <p className="step-no">0{index + 1}</p>
                <h3>{t(key)}</h3>
                <p className="muted">{t(`${key}Text`)}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <SectionHead kicker={t('officesLabel')} title={t('officesTitle')} to="/offices" linkLabel={t('viewAll')} />
          <div className="card-grid">
            {offices.map((office) => (
              <article className="office-card" key={office.id}>
                <span className={isOpenNow(office.hours_weekly) ? 'pill pill-open' : 'pill pill-returned'}>
                  {isOpenNow(office.hours_weekly) ? t('openNow') : t('closed')}
                </span>
                <h3>{localizedName(office, lang)}</h3>
                <p className="muted">{localizedBuilding(office.building, lang)}</p>
                <p className="muted">{localizedHours(office.hours, lang)}</p>
                <p className="muted">{office.phone}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <SectionHead kicker={t('noticesLabel')} title={t('noticesTitle')} to="/notices" linkLabel={t('viewAll')} />
          {ready && notices.length === 0 && <p className="empty">{t('noNotices')}</p>}
          {!ready && <SkeletonCards count={3} className="notice-grid" />}
          <div className="notice-grid">
            {notices.map((notice) => {
              const title = lang === 'zh' ? notice.title_zh : notice.title_en
              const body = lang === 'zh' ? notice.body_zh : notice.body_en
              return (
                <Link className="notice-card" key={notice.id} to={`/notices/${notice.id}`}>
                  <p className="muted">{formatFullDate(notice.created_at, lang)}</p>
                  <h3>{title}</h3>
                  <p className="excerpt">{body}</p>
                  <span className="read-more">{t('readMore')}</span>
                </Link>
              )
            })}
          </div>
        </div>
      </section>
    </>
  )
}
