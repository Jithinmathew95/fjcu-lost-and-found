import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { formatFullDate } from '../lib/format'
import { SkeletonLines } from '../components/Skeleton'
import { usePageTitle } from '../lib/usePageTitle'
import { signedPhotoMap } from '../lib/photos'

export default function NoticeDetail() {
  const { id } = useParams()
  const { t, lang } = useI18n()
  const [notice, setNotice] = useState(null)
  const [photo, setPhoto] = useState('')
  const [loading, setLoading] = useState(true)
  const title = notice ? (lang === 'zh' ? notice.title_zh : notice.title_en) : ''
  usePageTitle(title || t('notices'))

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

  if (loading) return <div className="wrap section"><SkeletonLines count={5} /></div>
  if (!notice || !notice.published) return <div className="wrap section"><p className="empty">{t('noNotices')}</p></div>

  return (
    <article className="wrap section narrow">
      <p className="kicker"><Link to="/notices">{t('allNotices')}</Link></p>
      <h1>{title}</h1>
      <p className="muted">{formatFullDate(notice.created_at, lang)}</p>
      {photo && <img src={photo} alt="" />}
      <div className="prose"><p>{lang === 'zh' ? notice.body_zh : notice.body_en}</p></div>
    </article>
  )
}
