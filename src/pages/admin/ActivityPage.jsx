import { useEffect, useState } from 'react'
import { useI18n } from '../../i18n'
import { supabase } from '../../lib/supabase'

export default function ActivityPage() {
  const { t } = useI18n()
  const [rows, setRows] = useState([])

  useEffect(() => {
    supabase.from('activity_log').select('id, action, entity, summary, created_at, profiles(name)').order('created_at', { ascending: false }).limit(100).then(({ data }) => setRows(data || []))
  }, [])

  return (
    <div>
      <h1>{t('activity')}</h1>
      {rows.length === 0 && <p className="empty">{t('noItems')}</p>}
      <div className="table-wrap">
        <table>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{new Date(row.created_at).toLocaleString()}</td>
                <td>{row.profiles?.name || '—'}</td>
                <td>{row.action}</td>
                <td>{row.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
