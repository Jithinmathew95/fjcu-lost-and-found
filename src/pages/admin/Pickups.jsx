import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth'
import { useI18n } from '../../i18n'
import { supabase } from '../../lib/supabase'
import { taipeiDay } from '../../lib/hours'

export default function Pickups() {
  const auth = useAuth()
  const { t, lang } = useI18n()
  const [rows, setRows] = useState([])
  const [error, setError] = useState('')

  async function load() {
    const day = taipeiDay()
    const start = new Date(`${day}T00:00:00+08:00`).toISOString()
    const end = new Date(new Date(`${day}T00:00:00+08:00`).getTime() + 86400000).toISOString()
    let query = supabase.from('pickup_bookings').select('id, starts_at, office_id, items(id, title, status)').gte('starts_at', start).lt('starts_at', end).order('starts_at')
    if (auth.profile?.role === 'desk') query = query.eq('office_id', auth.profile.desk_office_id)
    const { data, error: loadError } = await query
    if (loadError) throw loadError
    setRows(data || [])
  }

  useEffect(() => {
    if (!auth.profile) return undefined
    load().catch((err) => setError(err.message))
  }, [auth.profile])

  async function returned(itemId) {
    const { error: rpcError } = await supabase.rpc('mark_returned', { p_item_id: itemId })
    if (rpcError) setError(rpcError.message)
    else load()
  }

  return (
    <div>
      <h1>{t('todayPickups')}</h1>
      {error && <p className="error">{error}</p>}
      {rows.length === 0 && <p className="empty">{t('noItems')}</p>}
      {rows.map((row) => (
        <article className="panel" key={row.id}>
          <p><Link to={`/items/${row.items?.id}`}>{row.items?.title}</Link></p>
          <p>{new Date(row.starts_at).toLocaleString(lang === 'zh' ? 'zh-TW' : 'en-GB', { timeZone: 'Asia/Taipei' })}</p>
          {row.items?.status !== 'returned' && (
            <button className="pill pill-approve" type="button" onClick={() => returned(row.items.id)}>{t('markReturned')}</button>
          )}
        </article>
      ))}
    </div>
  )
}
