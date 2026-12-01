import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PageBand from '../components/PageBand'
import { SkeletonCards } from '../components/Skeleton'
import { useI18n } from '../i18n'
import { usePageTitle } from '../lib/usePageTitle'
import { supabase } from '../lib/supabase'
import { formatFullDate } from '../lib/format'

export default function Notices() {
  const { t, lang } = useI18n()
  usePageTitle(t('notices'))
  const [rows, setRows] = useState([])
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!supabase) return
    supabase.from('notices').select('id, title_en, title_zh, body_en, body_zh, created_at').eq('published', true).order('created_at', { ascending: false }).then(({ data }) => {
      setRows(data || [])
      setReady(true)
    })
  }, [])

  return (
    <>
      <PageBand title={t('notices')} intro={t('noticesIntro')} />
      <div className="wrap section">
        {!ready && <SkeletonCards count={3} className="notice-grid" />}
        {ready && rows.length === 0 && <p className="empty">{t('noNotices')}</p>}
        <div className="notice-grid">
          {rows.map((notice) => (
            <Link className="notice-card" key={notice.id} to={`/notices/${notice.id}`}>
              <p className="muted">{formatFullDate(notice.created_at, lang)}</p>
              <h3>{lang === 'zh' ? notice.title_zh : notice.title_en}</h3>
              <p className="excerpt">{lang === 'zh' ? notice.body_zh : notice.body_en}</p>
              <span className="read-more">{t('readMore')}</span>
            </Link>
          ))}
        </div>
      </div>
    </>
  )
}
