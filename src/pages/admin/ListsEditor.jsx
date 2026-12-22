import { useEffect, useState } from 'react'
import { useI18n } from '../../i18n'
import { supabase } from '../../lib/supabase'

export default function ListsEditor() {
  const { t } = useI18n()
  const [categories, setCategories] = useState([])
  const [places, setPlaces] = useState([])
  const [offices, setOffices] = useState([])
  const [error, setError] = useState('')

  function load() {
    supabase.from('categories').select('id, name, name_zh').order('sort_order').then(({ data }) => setCategories(data || []))
    supabase.from('places').select('id, name, name_zh, latitude, longitude').order('sort_order').then(({ data }) => setPlaces(data || []))
    supabase.from('drop_off_points').select('id, name, name_zh, hours, phone, hours_weekly').order('sort_order').then(({ data }) => setOffices(data || []))
  }

  useEffect(load, [])

  async function save(table, row) {
    setError('')
    const { error: updateError } = await supabase.from(table).update(row).eq('id', row.id)
    if (updateError) setError(updateError.message)
    else load()
  }

  return (
    <div>
      <h1>{t('lists')}</h1>
      {error && <p className="error">{error}</p>}
      <h2>{t('categories')}</h2>
      {categories.map((row) => <NameRow key={row.id} row={row} onSave={(next) => save('categories', next)} />)}
      <h2>{t('place')}</h2>
      {places.map((row) => (
        <NameRow key={row.id} row={row} extra={['latitude', 'longitude']} onSave={(next) => save('places', {
          ...next,
          latitude: next.latitude === '' ? null : Number(next.latitude),
          longitude: next.longitude === '' ? null : Number(next.longitude),
        })} />
      ))}
      <h2>{t('offices')}</h2>
      {offices.map((row) => <NameRow key={row.id} row={{ ...row, hours_weekly: JSON.stringify(row.hours_weekly) }} extra={['hours', 'phone', 'hours_weekly']} onSave={(next) => save('drop_off_points', { ...next, hours_weekly: JSON.parse(next.hours_weekly) })} />)}
    </div>
  )
}

function NameRow({ row, extra = [], onSave }) {
  const { t } = useI18n()
  const [form, setForm] = useState(row)
  return (
    <form className="row-actions" onSubmit={(event) => { event.preventDefault(); onSave(form) }}>
      <input aria-label={t('nameEn')} placeholder={t('nameEn')} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
      <input aria-label={t('nameZh')} placeholder={t('nameZh')} value={form.name_zh} onChange={(event) => setForm({ ...form, name_zh: event.target.value })} />
      {extra.map((key) => (
        <input key={key} aria-label={t(key === 'hours_weekly' ? 'hoursWeekly' : key === 'name_zh' ? 'nameZh' : key)} placeholder={t(key === 'hours_weekly' ? 'hoursWeekly' : key)} value={form[key] ?? ''} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
      ))}
      <button className="ghost" type="submit">{t('save')}</button>
    </form>
  )
}
