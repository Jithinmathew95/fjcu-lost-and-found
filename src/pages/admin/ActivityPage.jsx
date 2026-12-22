import { useEffect, useState } from 'react'
import { useI18n } from '../../i18n'
import { supabase } from '../../lib/supabase'

const ACTION_KEY = {
  approved: 'approve',
  rejected: 'reject',
  returned: 'markReturned',
  archived: 'archive',
  deleted: 'delete',
  edited: 'edit',
  role: 'role',
}

function activitySummary(summary, t) {
  if (!summary) return ''
  const exact = {
    'Approved a claim': t('activityApproved'),
    'Rejected a claim': t('activityRejected'),
    'Marked an item returned': t('activityReturned'),
    'Rejected a desk application': t('activityRejectedApp'),
    'Deleted a notice': t('activityDeletedNotice'),
  }
  if (exact[summary]) return exact[summary]
  if (summary.startsWith('Deleted ')) return t('activityDeleted').replace('{title}', summary.slice(8))
  const bulk = summary.match(/^Archived (\d+) unclaimed items older than (\d+) days$/)
  if (bulk) return t('activityBulkArchive').replace('{n}', bulk[1]).replace('{days}', bulk[2])
  const closed = summary.match(/^Closed a lost report \((found_it|no_longer_needed)\): (.+)$/)
  if (closed) {
    const reason = closed[1] === 'found_it' ? t('foundIt') : t('noLongerNeeded')
    return t('activityClosedLost').replace('{reason}', reason).replace('{title}', closed[2])
  }
  if (summary.startsWith('Archived ')) return t('activityArchived').replace('{title}', summary.slice(9))
  if (summary.startsWith('Edited a ') && summary.endsWith(' row')) {
    return t('activityEditedList').replace('{name}', summary.slice(9, -4))
  }
  if (summary.startsWith('Edited ')) return t('activityEdited').replace('{title}', summary.slice(7))
  if (summary.startsWith('Changed a back-office role to ')) {
    return t('activityRole').replace('{role}', summary.slice(30))
  }
  if (summary.startsWith('Archived ') || summary.includes('unclaimed items older than')) return summary
  return summary
}

export default function ActivityPage() {
  const { t, lang } = useI18n()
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
                <td>{new Date(row.created_at).toLocaleString(lang === 'zh' ? 'zh-TW' : 'en-GB', { timeZone: 'Asia/Taipei' })}</td>
                <td>{row.profiles?.name || t('staffMember')}</td>
                <td>{ACTION_KEY[row.action] ? t(ACTION_KEY[row.action]) : row.action}</td>
                <td>{activitySummary(row.summary, t)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
