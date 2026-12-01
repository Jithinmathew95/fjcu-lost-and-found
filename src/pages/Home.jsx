import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import ItemCard from '../components/ItemCard'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { ITEM_FIELDS, localizedName } from '../lib/format'
import { hidesPhoto, signedPhotoMap } from '../lib/photos'
import { isOpenNow } from '../lib/hours'

const ICONS = {
  electronics: 'M4 7h16v10H4z M8 17v2h8v-2',
  bags: 'M7 8h10l1 12H6z M9 8V6a3 3 0 0 1 6 0v2',
  wallets: 'M4 8h16v8H4z M4 11h16',
  keys: 'M8 12a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm3-3h8l-2 2 2 2',
  id_cards: 'M4 6h16v12H4z M8 10h6 M8 13h4',
  water_bottles: 'M10 3h4v3l1 2v12H9V8l1-2z',
  umbrellas: 'M4 10a8 8 0 0 1 16 0H4zm8 0v8a2 2 0 0 1-4 0',
  clothing: 'M8 6l4 3 4-3 4 3-3 3v8H7v-8L4 9z',
  books: 'M5 5h6v14H5z M13 5h6v14h-6z',
  other: 'M12 4l2 5h5l-4 3 2 5-5-3-5 3 2-5-4-3h5z',
}

export default function Home() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [stats, setStats] = useState(null)
  const [items, setItems] = useState([])
  const [photos, setPhotos] = useState({})
  const [categories, setCategories] = useState([])
  const [offices, setOffices] = useState([])
  const [notices, setNotices] = useState([])

  useEffect(() => {
    if (!supabase) return
    supabase.rpc('board_stats').then(({ data }) => setStats(data))
    supabase.from('categories').select('id, name, name_zh, slug').order('sort_order').then(({ data }) => setCategories(data || []))
    supabase.from('drop_off_points').select('id, name, name_zh, building, hours, hours_weekly, phone').order('sort_order').then(({ data }) => setOffices(data || []))
    supabase.from('notices').select('id, title_en, title_zh, created_at').eq('published', true).order('created_at', { ascending: false }).limit(3).then(({ data }) => setNotices(data || []))
    supabase.from('items').select(ITEM_FIELDS).eq('kind', 'found').order('created_at', { ascending: false }).limit(4).then(async ({ data }) => {
      const rows = data || []
      setItems(rows)
      setPhotos(await signedPhotoMap(rows.filter((item) => !hidesPhoto(item)).map((item) => item.photo_path)))
    })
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
          <p className="kicker">{t('recentLabel')}</p>
          <h2>{t('recent')}</h2>
          <div className="card-grid">
            {items.map((item) => <ItemCard key={item.id} item={item} photoUrl={photos[item.photo_path]} />)}
          </div>
          {items.length === 0 && <p className="empty">{t('noItems')}</p>}
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <p className="kicker">{t('categoriesLabel')}</p>
          <h2>{t('categories')}</h2>
          <div className="card-grid">
            {categories.map((category) => (
              <Link className="category-tile" key={category.id} to={`/found?category=${category.id}`}>
                <svg viewBox="0 0 24 24" fill="none" stroke="#1b2838" strokeWidth="1.6">
                  <path d={ICONS[category.slug] || ICONS.other} />
                </svg>
                <strong>{localizedName(category, lang)}</strong>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <p className="kicker">{t('howLabel')}</p>
          <h2>{t('howTitle')}</h2>
          <div className="steps">
            {['step1', 'step2', 'step3'].map((key, index) => (
              <article key={key}>
                <p className="step-no">0{index + 1}</p>
                <h3>{t(key)}</h3>
                <p className="muted">{t(`${key}Text`)}</p>
              </article>
            ))}
          </div>
          <p><Link to="/how-it-works">{t('how')}</Link></p>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <p className="kicker">{t('officesLabel')}</p>
          <h2>{t('officesTitle')}</h2>
          <div className="card-grid">
            {offices.map((office) => (
              <article className="office-card" key={office.id}>
                <span className={isOpenNow(office.hours_weekly) ? 'pill pill-open' : 'pill pill-returned'}>
                  {isOpenNow(office.hours_weekly) ? t('openNow') : t('closed')}
                </span>
                <h3>{localizedName(office, lang)}</h3>
                <p className="muted">{office.building}</p>
                <p className="muted">{office.hours}</p>
                <p className="muted">{office.phone}</p>
              </article>
            ))}
          </div>
          <p><Link to="/offices">{t('offices')}</Link></p>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <p className="kicker">{t('noticesLabel')}</p>
          <h2>{t('noticesTitle')}</h2>
          {notices.length === 0 && <p className="empty">{t('noNotices')}</p>}
          {notices.map((notice) => (
            <p key={notice.id}><Link to={`/notices/${notice.id}`}>{lang === 'zh' ? notice.title_zh : notice.title_en}</Link></p>
          ))}
          <p><Link to="/notices">{t('seeAll')}</Link></p>
        </div>
      </section>
    </>
  )
}
