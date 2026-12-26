import { useEffect, useState } from 'react'
import { useI18n } from '../../i18n'
import { supabase } from '../../lib/supabase'
import { formatFullDate, formatTaipeiDate, localizedName } from '../../lib/format'

const ACTION_KEY = {
  approved: 'approve',
  rejected: 'reject',
  returned: 'markReturned',
  archived: 'archive',
  deleted: 'delete',
  edited: 'edit',
  role: 'role',
}

const FIELD_ORDER = [
  'title',
  'kind',
  'description',
  'status',
  'category_id',
  'place_id',
  'drop_off_id',
  'happened_on',
  'photo_path',
  'latitude',
  'longitude',
  'archived_at',
  'returned_at',
  'close_reason',
  'item_id',
  'review_note',
  'archived_count',
  'older_than_days',
]

const FIELD_LABEL = {
  title: 'itemName',
  kind: 'kind',
  description: 'activityDescription',
  status: 'status',
  category_id: 'category',
  place_id: 'place',
  drop_off_id: 'office',
  happened_on: 'activityDate',
  photo_path: 'photoStep',
  latitude: 'latitude',
  longitude: 'longitude',
  archived_at: 'activityArchivedAt',
  returned_at: 'activityReturnedAt',
  close_reason: 'activityCloseReason',
  item_id: 'csvItem',
  review_note: 'activityReviewNote',
  archived_count: 'activityArchivedCount',
  older_than_days: 'activityOlderThanDays',
}

const STATUS_KEY = {
  open: 'statusOpen',
  claimed: 'statusClaimed',
  returned: 'statusReturned',
  pending: 'statusPending',
  approved: 'approved',
  rejected: 'statusRejected',
  collected: 'collected',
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

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null
}

function sameValue(left, right) {
  if (left == null && right == null) return true
  return JSON.stringify(left) === JSON.stringify(right)
}

function changedFields(oldValues, newValues) {
  const before = asObject(oldValues)
  const after = asObject(newValues)
  if (!before && !after) return []
  return FIELD_ORDER.filter((key) => !sameValue(before?.[key], after?.[key]))
}

function lookupName(rows, id, lang) {
  if (id == null || id === '') return ''
  const row = rows.find((item) => Number(item.id) === Number(id))
  return localizedName(row, lang) || String(id)
}

function formatStamp(iso, lang) {
  if (!iso) return ''
  return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-TW' : 'en-GB', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: lang === 'zh' ? 'numeric' : 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))
}

function formatField(key, value, lookups, lang, t) {
  if (value == null || value === '') return t('activityNone')
  if (key === 'category_id') return lookupName(lookups.categories, value, lang)
  if (key === 'place_id') return lookupName(lookups.places, value, lang)
  if (key === 'drop_off_id') return lookupName(lookups.offices, value, lang)
  if (key === 'item_id') return lookups.items[String(value)] || String(value)
  if (key === 'status') return STATUS_KEY[value] ? t(STATUS_KEY[value]) : String(value)
  if (key === 'kind') return value === 'lost' ? t('kindLost') : value === 'found' ? t('kindFound') : String(value)
  if (key === 'close_reason') {
    if (value === 'found_it') return t('foundIt')
    if (value === 'no_longer_needed') return t('noLongerNeeded')
    return String(value)
  }
  if (key === 'happened_on') return formatFullDate(String(value), lang)
  if (key === 'archived_at' || key === 'returned_at') return formatStamp(value, lang) || formatTaipeiDate(value, lang)
  if (key === 'photo_path') {
    const name = String(value).split('/').pop()
    return name || t('photoStep')
  }
  return String(value)
}

function changeLines(row, lookups, lang, t) {
  const fields = changedFields(row.old_values, row.new_values)
  const before = asObject(row.old_values) || {}
  const after = asObject(row.new_values) || {}
  return fields.map((key) => {
    const label = t(FIELD_LABEL[key])
    const oldText = formatField(key, before[key], lookups, lang, t)
    const newText = formatField(key, after[key], lookups, lang, t)
    return `${label}: ${oldText} → ${newText}`
  })
}

export default function ActivityPage() {
  const { t, lang } = useI18n()
  const [rows, setRows] = useState([])
  const [error, setError] = useState('')
  const [lookups, setLookups] = useState({ categories: [], places: [], offices: [], items: {} })

  useEffect(() => {
    let alive = true
    async function load() {
      const [logResult, categoryResult, placeResult, officeResult] = await Promise.all([
        supabase.from('activity_log').select('id, action, entity, summary, created_at, old_values, new_values, profiles(name)').order('created_at', { ascending: false }).limit(100),
        supabase.from('categories').select('id, name, name_zh'),
        supabase.from('places').select('id, name, name_zh'),
        supabase.from('drop_off_points').select('id, name, name_zh'),
      ])
      if (logResult.error) {
        if (alive) setError(logResult.error.message)
        return
      }
      const nextRows = logResult.data || []
      const itemIds = [...new Set(nextRows.flatMap((row) => {
        const ids = []
        if (row.old_values?.item_id != null) ids.push(row.old_values.item_id)
        if (row.new_values?.item_id != null) ids.push(row.new_values.item_id)
        return ids
      }))]
      let items = {}
      if (itemIds.length) {
        const { data } = await supabase.from('items').select('id, title').in('id', itemIds)
        items = Object.fromEntries((data || []).map((item) => [String(item.id), item.title]))
      }
      if (!alive) return
      setRows(nextRows)
      setLookups({
        categories: categoryResult.data || [],
        places: placeResult.data || [],
        offices: officeResult.data || [],
        items,
      })
    }
    load()
    return () => { alive = false }
  }, [])

  return (
    <div>
      <h1>{t('activity')}</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {rows.length === 0 && !error && <p className="empty">{t('noItems')}</p>}
      <div className="table-wrap">
        <table>
          <tbody>
            {rows.map((row) => {
              const changes = changeLines(row, lookups, lang, t)
              return (
                <tr key={row.id}>
                  <td>{new Date(row.created_at).toLocaleString(lang === 'zh' ? 'zh-TW' : 'en-GB', { timeZone: 'Asia/Taipei' })}</td>
                  <td>{row.profiles?.name || t('staffMember')}</td>
                  <td>{ACTION_KEY[row.action] ? t(ACTION_KEY[row.action]) : row.action}</td>
                  <td>
                    {activitySummary(row.summary, t)}
                    {changes.length > 0 && (
                      <ul className="activity-changes">
                        {changes.map((line) => <li key={line}>{line}</li>)}
                      </ul>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
