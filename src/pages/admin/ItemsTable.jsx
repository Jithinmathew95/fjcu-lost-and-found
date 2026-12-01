import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import StatusBadge from '../../components/StatusBadge'
import { useAuth } from '../../auth'
import { useI18n } from '../../i18n'
import { supabase } from '../../lib/supabase'
import { ITEM_FIELDS, localizedName, todayInputValue } from '../../lib/format'
import { removeItemPhoto } from '../../lib/photos'

export default function ItemsTable() {
  const auth = useAuth()
  const { t, lang } = useI18n()
  const [items, setItems] = useState([])
  const [categories, setCategories] = useState([])
  const [places, setPlaces] = useState([])
  const [offices, setOffices] = useState([])
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [editing, setEditing] = useState(null)
  const [days, setDays] = useState(30)
  const [error, setError] = useState('')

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
    return true
  })

  async function run(action) {
    setError('')
    try {
      await action()
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div>
      <h1>{t('items')}</h1>
      {error && <p className="error">{error}</p>}
      <div className="row-actions">
        <input placeholder={t('search')} value={q} onChange={(event) => setQ(event.target.value)} />
        <select aria-label={t('status')} value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">{t('any')}</option>
          <option value="open">{t('statusOpen')}</option>
          <option value="claimed">{t('statusClaimed')}</option>
          <option value="returned">{t('statusReturned')}</option>
        </select>
      </div>
      {auth.isAdmin && (
        <form className="row-actions" onSubmit={(event) => {
          event.preventDefault()
          run(async () => {
            const { error: rpcError } = await supabase.rpc('archive_unclaimed', { p_days: Number(days) })
            if (rpcError) throw rpcError
          })
        }}>
          <label>{t('bulkArchive')}<input type="number" min="1" value={days} onChange={(event) => setDays(event.target.value)} /></label>
          <button className="ghost" type="submit">{t('archive')}</button>
        </form>
      )}
      <div className="table-wrap">
        <table>
          <thead><tr><th>{t('itemName')}</th><th>{t('place')}</th><th>{t('status')}</th><th></th></tr></thead>
          <tbody>
            {shown.map((item) => (
              <tr key={item.id}>
                <td><Link to={`/items/${item.id}`}>{item.title}</Link>{item.archived_at ? ' · archived' : ''}</td>
                <td>{localizedName(item.places, lang)}</td>
                <td><StatusBadge status={item.status} /></td>
                <td className="row-actions">
                  {item.status !== 'returned' && <button className="pill pill-approve" type="button" onClick={() => run(() => supabase.rpc('mark_returned', { p_item_id: item.id }).then(({ error: rpcError }) => { if (rpcError) throw rpcError }))}>{t('markReturned')}</button>}
                  <button className="ghost" type="button" onClick={() => setEditing(item)}>{t('edit')}</button>
                  {!item.archived_at && <button className="ghost" type="button" onClick={() => run(async () => {
                    const { error: updateError } = await supabase.from('items').update({ archived_at: new Date().toISOString() }).eq('id', item.id)
                    if (updateError) throw updateError
                  })}>{t('archive')}</button>}
                  <button className="pill pill-reject" type="button" onClick={() => {
                    if (!window.confirm(item.title)) return
                    run(async () => {
                      const { error: deleteError } = await supabase.from('items').delete().eq('id', item.id)
                      if (deleteError) throw deleteError
                      await removeItemPhoto(item.photo_path)
                    })
                  }}>{t('delete')}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && (
        <EditRow item={editing} categories={categories} places={places} offices={offices} lang={lang} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} />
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

  async function save(event) {
    event.preventDefault()
    const { error: updateError } = await supabase.from('items').update({
      title: title.trim(),
      category_id: Number(categoryId),
      place_id: Number(placeId),
      drop_off_id: item.kind === 'found' ? Number(officeId) : null,
      happened_on: happenedOn,
    }).eq('id', item.id)
    if (updateError) setError(updateError.message)
    else onSaved()
  }

  return (
    <form className="stack panel" onSubmit={save}>
      <input value={title} onChange={(event) => setTitle(event.target.value)} />
      <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>{categories.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}</select>
      <select value={placeId} onChange={(event) => setPlaceId(event.target.value)}>{places.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}</select>
      {item.kind === 'found' && <select value={officeId} onChange={(event) => setOfficeId(event.target.value)}>{offices.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}</select>}
      <input type="date" value={happenedOn} onChange={(event) => setHappenedOn(event.target.value)} />
      {error && <p className="error">{error}</p>}
      <div className="row-actions"><button className="btn" type="submit">{t('save')}</button><button className="ghost" type="button" onClick={onClose}>{t('cancel')}</button></div>
    </form>
  )
}
