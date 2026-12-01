import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth'
import { useI18n } from '../../i18n'
import { supabase } from '../../lib/supabase'
import { todayInputValue, localizedName } from '../../lib/format'
import { uploadItemPhoto } from '../../lib/photos'

export default function Intake() {
  const auth = useAuth()
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const [categories, setCategories] = useState([])
  const [places, setPlaces] = useState([])
  const [offices, setOffices] = useState([])
  const [title, setTitle] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [placeId, setPlaceId] = useState('')
  const [officeId, setOfficeId] = useState(auth.profile?.role === 'desk' ? String(auth.profile.desk_office_id) : '')
  const [happenedOn, setHappenedOn] = useState(todayInputValue())
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.from('categories').select('id, name, name_zh, slug').order('sort_order').then(({ data }) => setCategories(data || []))
    supabase.from('places').select('id, name, name_zh').order('sort_order').then(({ data }) => setPlaces(data || []))
    supabase.from('drop_off_points').select('id, name, name_zh').order('sort_order').then(({ data }) => setOffices(data || []))
  }, [])

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    if (!file) {
      setError(t('needPhoto'))
      return
    }
    if (!officeId) {
      setError(t('needOffice'))
      return
    }
    const category = categories.find((row) => String(row.id) === categoryId)
    try {
      const path = await uploadItemPhoto(file, auth.session.user.id, category?.slug)
      const { data, error: insertError } = await supabase.from('items').insert({
        kind: 'found',
        title: title.trim(),
        category_id: Number(categoryId),
        place_id: Number(placeId),
        happened_on: happenedOn,
        drop_off_id: Number(officeId),
        photo_path: path,
        status: 'open',
        posted_by: auth.session.user.id,
      }).select('id').single()
      if (insertError) throw insertError
      await supabase.from('item_photos').insert({ item_id: data.id, photo_path: path, sort_order: 0 })
      navigate(`/items/${data.id}`)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <form className="stack panel" onSubmit={onSubmit}>
      <h1>{t('intake')}</h1>
      <input placeholder={t('itemName')} value={title} onChange={(event) => setTitle(event.target.value)} required />
      <select aria-label={t('category')} value={categoryId} onChange={(event) => setCategoryId(event.target.value)} required>
        <option value="">{t('category')}</option>
        {categories.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}
      </select>
      <select aria-label={t('place')} value={placeId} onChange={(event) => setPlaceId(event.target.value)} required>
        <option value="">{t('place')}</option>
        {places.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}
      </select>
      <input type="date" value={happenedOn} onChange={(event) => setHappenedOn(event.target.value)} />
      {auth.profile?.role === 'desk' ? <p>{localizedName(offices.find((row) => String(row.id) === officeId), lang)}</p> : (
        <select aria-label={t('dropOff')} value={officeId} onChange={(event) => setOfficeId(event.target.value)}>
          <option value="">{t('dropOff')}</option>
          {offices.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}
        </select>
      )}
      <input type="file" accept="image/*" capture="environment" onChange={(event) => setFile(event.target.files?.[0] || null)} />
      {error && <p className="error">{error}</p>}
      <button className="btn" type="submit">{t('post')}</button>
    </form>
  )
}
