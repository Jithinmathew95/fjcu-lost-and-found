import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { formatWhen } from '../lib/format'
import { signedPhotoMap } from '../lib/photos'

export default function NoticeDetail() {
  const { id } = useParams()
  const { t, lang } = useI18n()
  const [notice, setNotice] = useState(null)
  const [photo, setPhoto] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.from('notices').select('id, title_en, title_zh, body_en, body_zh, photo_path, created_at, published').eq('id', id).maybeSingle().then(async ({ data }) => {
      if (!active) return
      setNotice(data)
      if (data?.photo_path) {
        const map = await signedPhotoMap([data.photo_path])
        if (active) setPhoto(map[data.photo_path] || '')
      }
      setLoading(false)
    })
    return () => { active = false }
  }, [id])

  if (loading) return <div className="wrap section"><p>{t('loading')}</p></div>
  if (!notice || !notice.published) return <div className="wrap section"><p className="empty">{t('noNotices')}</p></div>

  return (
    <article className="wrap section narrow">
      <p className="kicker"><Link to="/notices">{t('notices')}</Link></p>
      <h1>{lang === 'zh' ? notice.title_zh : notice.title_en}</h1>
      <p className="muted">{formatWhen(notice.created_at.slice(0, 10), lang)}</p>
      {photo && <img src={photo} alt="" />}
      <div className="prose"><p>{lang === 'zh' ? notice.body_zh : notice.body_en}</p></div>
    </article>
  )
}
