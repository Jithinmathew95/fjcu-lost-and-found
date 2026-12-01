import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { formatWhen } from '../lib/format'

export default function Notices() {
  const { t, lang } = useI18n()
  const [rows, setRows] = useState([])

  useEffect(() => {
    if (!supabase) return
    supabase.from('notices').select('id, title_en, title_zh, body_en, body_zh, created_at').eq('published', true).order('created_at', { ascending: false }).then(({ data }) => setRows(data || []))
  }, [])

  return (
    <div className="wrap section">
      <p className="kicker">{t('noticesLabel')}</p>
      <h1>{t('notices')}</h1>
      {rows.length === 0 && <p className="empty">{t('noNotices')}</p>}
      <div className="stack">
        {rows.map((notice) => (
          <Link className="notice-card" key={notice.id} to={`/notices/${notice.id}`}>
            <h3>{lang === 'zh' ? notice.title_zh : notice.title_en}</h3>
            <p className="muted">{formatWhen(notice.created_at.slice(0, 10), lang)}</p>
            <p>{(lang === 'zh' ? notice.body_zh : notice.body_en).slice(0, 160)}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
