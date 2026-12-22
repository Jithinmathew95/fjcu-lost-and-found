import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import StatusBadge from '../../components/StatusBadge'
import { useAuth } from '../../auth'
import { useI18n } from '../../i18n'
import { supabase } from '../../lib/supabase'
import { ITEM_FIELDS, localizedName, todayInputValue } from '../../lib/format'
import { taipeiDay } from '../../lib/hours'
import { removeItemPhoto } from '../../lib/photos'
import { csvFilename, downloadCsv, formatTaipeiStamp } from '../../lib/csv'

const COLUMN_KEY = 'fjcu-items-columns'
const DEFAULT_COLUMNS = { place: true, office: true, dateFound: true, status: true }

function readColumns() {
  try {
    const raw = localStorage.getItem(COLUMN_KEY)
    if (!raw) return DEFAULT_COLUMNS
    return { ...DEFAULT_COLUMNS, ...JSON.parse(raw) }
  } catch {
    return DEFAULT_COLUMNS
  }
}

export default function ItemsTable() {
  const auth = useAuth()
  const { t, lang } = useI18n()
  const [items, setItems] = useState([])
  const [categories, setCategories] = useState([])
  const [places, setPlaces] = useState([])
  const [offices, setOffices] = useState([])
  const [params] = useSearchParams()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [demoFilter, setDemoFilter] = useState('all')
  const [sort, setSort] = useState('newest')
  const [columns, setColumns] = useState(readColumns)
  const [columnsOpen, setColumnsOpen] = useState(false)
  const openOld = params.get('alert') === 'open30'
  const [editing, setEditing] = useState(null)
  const [days, setDays] = useState(30)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const noticeRef = useRef(null)

  async function load() {
    let query = supabase.from('items').select(ITEM_FIELDS).order('created_at', { ascending: false })
    if (auth.profile?.role === 'desk') query = query.eq('drop_off_id', auth.profile.desk_office_id)
    const { data, error: loadError } = await query
    if (loadError) throw loadError
    setItems(data || [])
  }

  useEffect(() => {
    if (!auth.profile) return
    load().catch((err) => setError(err.message))
    supabase.from('categories').select('id, name, name_zh').order('sort_order').then(({ data }) => setCategories(data || []))
    supabase.from('places').select('id, name, name_zh').order('sort_order').then(({ data }) => setPlaces(data || []))
    supabase.from('drop_off_points').select('id, name, name_zh').order('sort_order').then(({ data }) => setOffices(data || []))
  }, [auth.profile])

  const shown = items.filter((item) => {
    if (q && !item.title.toLowerCase().includes(q.toLowerCase())) return false
    if (status && item.status !== status) return false
    if (demoFilter === 'real' && item.is_demo) return false
    if (demoFilter === 'demo' && !item.is_demo) return false
    if (openOld) {
      const cutoff = taipeiDay(new Date(Date.parse(`${taipeiDay()}T00:00:00+08:00`) - 30 * 86400000))
      if (item.kind !== 'found' || item.status !== 'open' || item.archived_at || !(item.happened_on < cutoff)) return false
    }
    return true
  }).sort((a, b) => {
    if (sort === 'oldest') return Date.parse(a.created_at) - Date.parse(b.created_at)
    if (sort === 'title') return (a.title || '').localeCompare(b.title || '', lang === 'zh' ? 'zh-Hant' : 'en')
    if (sort === 'dateFound') return String(b.happened_on || '').localeCompare(String(a.happened_on || ''))
    return Date.parse(b.created_at) - Date.parse(a.created_at)
  })

  function setColumn(key, value) {
    setColumns((current) => {
      const next = { ...current, [key]: value }
      try {
        localStorage.setItem(COLUMN_KEY, JSON.stringify(next))
      } catch {
        /* private mode or blocked storage */
      }
      return next
    })
  }

  function exportCsv() {
    downloadCsv(
      csvFilename('items'),
      [t('csvTitle'), t('kind'), t('category'), t('place'), t('office'), t('dateFound'), t('status'), t('posted'), t('returned'), t('archived'), t('demoTag')],
      shown.map((item) => [
        item.title || '',
        item.kind === 'lost' ? t('kindLost') : t('kindFound'),
        localizedName(item.categories, lang),
        localizedName(item.places, lang),
        localizedName(item.drop_off_points, lang),
        item.happened_on || '',
        item.status === 'open' ? t('statusOpen') : item.status === 'claimed' ? t('statusClaimed') : t('statusReturned'),
        formatTaipeiStamp(item.created_at),
        formatTaipeiStamp(item.returned_at),
        formatTaipeiStamp(item.archived_at),
        item.is_demo ? t('yes') : t('no'),
      ]),
    )
  }

  useEffect(() => {
    if (!notice && !error) return
    noticeRef.current?.scrollIntoView({ block: 'nearest' })
  }, [notice, error])

  async function run(action) {
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(t('savedNotice'))
      await load()
    } catch (err) {
      setError(err.message || t('saveFailed'))
    }
  }

  const closeEditor = useCallback(() => setEditing(null), [])

  function wrote(result) {
    if (result.error) throw result.error
    if (!result.data?.length) throw new Error(t('saveFailed'))
  }

  return (
    <div>
      <h1>{t('items')}</h1>
      {openOld && <p className="muted">{t('dashAlertOpen')}</p>}
      <div ref={noticeRef}>
        {notice && <p className="saved-note" role="status">{notice}</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <div className="office-toolbar">
        <label className="field">
          <span>{t('searchLabel')}</span>
          <input placeholder={t('search')} value={q} onChange={(event) => setQ(event.target.value)} />
        </label>
        <label className="field">
          <span>{t('status')}</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">{t('any')}</option>
            <option value="open">{t('statusOpen')}</option>
            <option value="claimed">{t('statusClaimed')}</option>
            <option value="returned">{t('statusReturned')}</option>
          </select>
        </label>
        <label className="field">
          <span>{t('demoFilter')}</span>
          <select value={demoFilter} onChange={(event) => setDemoFilter(event.target.value)}>
            <option value="all">{t('demoAll')}</option>
            <option value="real">{t('demoReal')}</option>
            <option value="demo">{t('demoOnly')}</option>
          </select>
        </label>
        <label className="field">
          <span>{t('sort')}</span>
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="newest">{t('newest')}</option>
            <option value="oldest">{t('oldest')}</option>
            <option value="title">{t('titleAz')}</option>
            <option value="dateFound">{t('sortDateFound')}</option>
          </select>
        </label>
        <div className="toolbar-actions">
          <div className="columns-menu">
            <button className="ghost" type="button" aria-expanded={columnsOpen} onClick={() => setColumnsOpen((open) => !open)}>{t('columns')}</button>
            {columnsOpen && (
              <div className="columns-panel">
                {[['place', 'place'], ['office', 'office'], ['dateFound', 'dateFound'], ['status', 'status']].map(([key, label]) => (
                  <label className="check" key={key}>
                    <input type="checkbox" checked={columns[key]} onChange={(event) => setColumn(key, event.target.checked)} />
                    <span>{t(label)}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <button className="ghost" type="button" onClick={exportCsv}>{t('exportCsv')}</button>
        </div>
      </div>
      {auth.isAdmin && (
        <form className="archive-row" onSubmit={(event) => {
          event.preventDefault()
          run(async () => {
            const { error: rpcError } = await supabase.rpc('archive_unclaimed', { p_days: Number(days) })
            if (rpcError) throw rpcError
          })
        }}>
          <label className="field">
            <span>{t('bulkArchive')}</span>
            <input type="number" min="1" value={days} onChange={(event) => setDays(event.target.value)} />
          </label>
          <button className="ghost" type="submit">{t('archive')}</button>
        </form>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t('itemName')}</th>
              {columns.place && <th>{t('place')}</th>}
              {columns.office && <th>{t('office')}</th>}
              {columns.dateFound && <th>{t('dateFound')}</th>}
              {columns.status && <th>{t('status')}</th>}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((item) => (
              <tr key={item.id}>
                <td>
                  {item.is_demo ? <span>{item.title}</span> : <Link to={`/items/${item.id}`}>{item.title}</Link>}
                  {item.is_demo && <span className="demo-tag">{t('demoTag')}</span>}
                  {item.archived_at ? ` · ${t('archived')}` : ''}
                </td>
                {columns.place && <td>{localizedName(item.places, lang)}</td>}
                {columns.office && <td>{localizedName(item.drop_off_points, lang)}</td>}
                {columns.dateFound && <td>{item.happened_on || ''}</td>}
                {columns.status && <td><StatusBadge status={item.status} /></td>}
                <td>
                  <div className="item-actions">
                    {item.status !== 'returned' && <button className="btn-approve" type="button" onClick={() => run(() => supabase.rpc('mark_returned', { p_item_id: item.id }).then(({ error: rpcError }) => { if (rpcError) throw rpcError }))}>{t('markReturned')}</button>}
                    <button className="ghost" type="button" onClick={() => setEditing(item)}>{t('edit')}</button>
                    {!item.archived_at && <button className="ghost" type="button" onClick={() => run(async () => {
                      wrote(await supabase.from('items').update({ archived_at: new Date().toISOString() }).eq('id', item.id).select('id'))
                    })}>{t('archive')}</button>}
                    {auth.isAdmin && (
                      <button className="btn-delete" type="button" onClick={() => {
                        if (!window.confirm(item.title)) return
                        run(async () => {
                          wrote(await supabase.from('items').delete().eq('id', item.id).select('id'))
                          await removeItemPhoto(item.photo_path)
                        })
                      }}>{t('delete')}</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && (
        <EditRow
          item={editing}
          categories={categories}
          places={places}
          offices={offices}
          lang={lang}
          onClose={closeEditor}
          onSaved={() => {
            setEditing(null)
            setError('')
            setNotice(t('savedNotice'))
            load()
          }}
        />
      )}
    </div>
  )
}

function EditRow({ item, categories, places, offices, lang, onClose, onSaved }) {
  const { t } = useI18n()
  const [title, setTitle] = useState(item.title)
  const [categoryId, setCategoryId] = useState(String(item.category_id))
  const [placeId, setPlaceId] = useState(String(item.place_id))
  const [officeId, setOfficeId] = useState(item.drop_off_id ? String(item.drop_off_id) : '')
  const [happenedOn, setHappenedOn] = useState(item.happened_on || todayInputValue())
  const [error, setError] = useState('')

  useEffect(() => {
    const field = document.getElementById('edit-title')
    field?.focus()
    field?.select()
    function onKey(event) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  async function save(event) {
    event.preventDefault()
    setError('')
    const { data, error: updateError } = await supabase.from('items').update({
      title: title.trim(),
      category_id: Number(categoryId),
      place_id: Number(placeId),
      drop_off_id: item.kind === 'found' ? Number(officeId) : null,
      happened_on: happenedOn,
    }).eq('id', item.id).select('id')
    if (updateError) {
      setError(updateError.message)
      return
    }
    if (!data?.length) {
      setError(t('saveFailed'))
      return
    }
    onSaved()
  }

  return createPortal(
    <div className="editor-backdrop" onClick={onClose}>
      <form className="stack panel editor-dialog" onSubmit={save} onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="edit-title">
        <input id="edit-title" aria-label={t('itemName')} value={title} onChange={(event) => setTitle(event.target.value)} required />
        <select aria-label={t('category')} value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>{categories.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}</select>
        <select aria-label={t('place')} value={placeId} onChange={(event) => setPlaceId(event.target.value)}>{places.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}</select>
        {item.kind === 'found' && <select aria-label={t('heldAt')} value={officeId} onChange={(event) => setOfficeId(event.target.value)}>{offices.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}</select>}
        <input aria-label={item.kind === 'found' ? t('dateFound') : t('dateLost')} type="date" value={happenedOn} onChange={(event) => setHappenedOn(event.target.value)} required />
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row-actions"><button className="btn" type="submit">{t('save')}</button><button className="ghost" type="button" onClick={onClose}>{t('cancel')}</button></div>
      </form>
    </div>,
    document.body,
  )
}
