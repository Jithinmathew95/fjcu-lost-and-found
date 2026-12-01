import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { SkeletonLines } from '../components/Skeleton'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'

const KIND_KEY = {
  claim_approved: 'approved',
  claim_rejected: 'notApproved',
  possible_match: 'matches',
  pickup_reminder: 'bookPickup',
  item_returned: 'statusReturned',
}

export default function Notifications() {
  const auth = useAuth()
  const { t } = useI18n()
  const location = useLocation()
  const [rows, setRows] = useState([])

  function load() {
    supabase.from('notifications').select('id, kind, item_id, body, read_at, created_at').order('created_at', { ascending: false }).then(({ data }) => setRows(data || []))
  }

  useEffect(() => {
    if (!supabase || !auth.session) return undefined
    load()
    const channel = supabase.channel('notes').on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, load).subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [auth.session])

  if (auth.loading) return <div className="wrap section"><SkeletonLines count={4} /></div>
  if (!auth.session) return <Navigate to="/login" replace state={{ next: location.pathname }} />

  async function markRead(id) {
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id)
    load()
  }

  return (
    <div className="wrap section">
      <h1>{t('notifications')}</h1>
      {rows.length === 0 && <p className="empty">{t('emptyBell')}</p>}
      {rows.map((row) => (
        <article className="panel" key={row.id}>
          <p><strong>{t(KIND_KEY[row.kind] || row.kind)}</strong></p>
          <p>{row.body}</p>
          {row.item_id && <p><Link to={`/items/${row.item_id}`}>{t('foundItems')}</Link></p>}
          {!row.read_at && <button className="ghost" type="button" onClick={() => markRead(row.id)}>{t('markRead')}</button>}
        </article>
      ))}
    </div>
  )
}
