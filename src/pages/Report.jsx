import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import MiniMap from '../components/MiniMap'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { todayInputValue, localizedName } from '../lib/format'
import { removeItemPhoto, uploadItemPhoto } from '../lib/photos'
import { suggestFromPhoto } from '../lib/tagPhoto'

export default function Report() {
  const auth = useAuth()
  const { t, lang } = useI18n()
  const location = useLocation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const kind = params.get('kind') === 'lost' ? 'lost' : 'found'
  const presetOffice = params.get('office') || ''
  const [step, setStep] = useState(1)
  const [categories, setCategories] = useState([])
  const [places, setPlaces] = useState([])
  const [offices, setOffices] = useState([])
  const [files, setFiles] = useState([])
  const [title, setTitle] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [placeId, setPlaceId] = useState('')
  const [officeId, setOfficeId] = useState(presetOffice)
  const [happenedOn, setHappenedOn] = useState(todayInputValue())
  const [pin, setPin] = useState(null)
  const [hint, setHint] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!supabase) return
    supabase.from('categories').select('id, name, name_zh, slug').order('sort_order').then(({ data }) => setCategories(data || []))
    supabase.from('places').select('id, name, name_zh, latitude, longitude').order('sort_order').then(({ data }) => setPlaces(data || []))
    supabase.from('drop_off_points').select('id, name, name_zh').order('sort_order').then(({ data }) => setOffices(data || []))
  }, [])

  if (auth.loading) return <div className="wrap section"><p>{t('loading')}</p></div>
  if (!auth.session) return <Navigate to="/login" replace state={{ next: `${location.pathname}${location.search}` }} />

  const category = categories.find((row) => String(row.id) === categoryId)
  const place = places.find((row) => String(row.id) === placeId)

  async function onFiles(event) {
    const next = [...files, ...Array.from(event.target.files || [])].slice(0, 3)
    setFiles(next)
    event.target.value = ''
    if (!next[0] || categoryId) return
    setHint(t('suggesting'))
    try {
      const suggestion = await suggestFromPhoto(next[0])
      const match = categories.find((row) => row.slug === suggestion.slug)
      if (match) setCategoryId(String(match.id))
      if (!title) setTitle(suggestion.title)
      setHint(t('suggested'))
    } catch {
      setHint(t('suggestFailed'))
    }
  }

  function nextStep() {
    setError('')
    if (step === 1 && kind === 'found' && files.length === 0) {
      setError(t('needPhoto'))
      return
    }
    if (step === 2 && (!title.trim() || !categoryId || !placeId || !happenedOn)) {
      setError(t('needChoices'))
      return
    }
    setStep((value) => value + 1)
  }

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    if (!title.trim() || !categoryId || !placeId || !happenedOn) {
      setError(t('needChoices'))
      return
    }
    if (kind === 'found' && files.length === 0) {
      setError(t('needPhoto'))
      return
    }
    if (kind === 'found' && !officeId) {
      setError(t('needOffice'))
      return
    }
    setSaving(true)
    const uploaded = []
    try {
      for (const file of files) {
        uploaded.push(await uploadItemPhoto(file, auth.session.user.id, category?.slug))
      }
      const { data, error: insertError } = await supabase.from('items').insert({
        kind,
        title: title.trim(),
        category_id: Number(categoryId),
        place_id: Number(placeId),
        happened_on: happenedOn,
        drop_off_id: kind === 'found' ? Number(officeId) : null,
        photo_path: uploaded[0] || null,
        status: 'open',
        posted_by: auth.session.user.id,
        latitude: pin?.lat || null,
        longitude: pin?.lng || null,
      }).select('id').single()
      if (insertError) throw insertError
      if (uploaded.length) {
        const { error: photoError } = await supabase.from('item_photos').insert(
          uploaded.map((path, index) => ({ item_id: data.id, photo_path: path, sort_order: index })),
        )
        if (photoError) throw photoError
      }
      navigate(`/items/${data.id}`)
    } catch (err) {
      await Promise.all(uploaded.map((path) => removeItemPhoto(path)))
      setError(err.message || 'Could not post the item.')
      setSaving(false)
    }
  }

  return (
    <section className="panel narrow">
      <h1>{kind === 'found' ? t('reportFound') : t('reportLost')}</h1>
      <div className="progress" aria-hidden="true">
        {[1, 2, 3].map((number) => <span key={number} className={number <= step ? 'on' : ''} />)}
      </div>
      <p className="muted">{step === 1 ? t('photoStep') : step === 2 ? t('detailsStep') : t('officeStep')}</p>
      <form className="stack" onSubmit={onSubmit}>
        {step === 1 && (
          <>
            <label className="photo-well">
              {files[0] ? <img src={URL.createObjectURL(files[0])} alt="" /> : t('addPhoto')}
              <input type="file" accept="image/*" capture="environment" onChange={onFiles} />
            </label>
            <p className="muted">{t('cameraHint')} {files.length}/3</p>
            {files.slice(1).map((file) => <p key={file.name}>{file.name}</p>)}
            {hint && <p className="muted">{hint}</p>}
          </>
        )}
        {step === 2 && (
          <>
            <input placeholder={t('itemName')} value={title} onChange={(event) => setTitle(event.target.value)} />
            <select aria-label={t('category')} value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              <option value="">{t('category')}</option>
              {categories.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}
            </select>
            <select aria-label={kind === 'found' ? t('foundAt') : t('lostAt')} value={placeId} onChange={(event) => setPlaceId(event.target.value)}>
              <option value="">{kind === 'found' ? t('foundAt') : t('lostAt')}</option>
              {places.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}
            </select>
            <label>{kind === 'found' ? t('dateFound') : t('dateLost')}
              <input type="date" value={happenedOn} onChange={(event) => setHappenedOn(event.target.value)} />
            </label>
          </>
        )}
        {step === 3 && (
          <>
            {kind === 'found' && (
              <select aria-label={t('dropOff')} value={officeId} onChange={(event) => setOfficeId(event.target.value)}>
                <option value="">{t('dropOff')}</option>
                {offices.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}
              </select>
            )}
            <p>{t('pinOptional')}</p>
            <p className="muted">{t('pinHint')}</p>
            <MiniMap
              height={220}
              onPick={setPin}
              markers={pin ? [{ id: 'pin', lat: pin.lat, lng: pin.lng }] : place?.latitude ? [{ id: 'place', lat: place.latitude, lng: place.longitude }] : []}
            />
            {pin && <button className="ghost" type="button" onClick={() => setPin(null)}>{t('clearPin')}</button>}
          </>
        )}
        {error && <p className="error">{error}</p>}
        <div className="row-actions">
          {step > 1 && <button className="ghost" type="button" onClick={() => setStep((value) => value - 1)}>{t('previous')}</button>}
          {step < 3 && <button className="btn" type="button" onClick={nextStep}>{t('next')}</button>}
          {step === 3 && <button className="btn" type="submit" disabled={saving}>{saving ? t('posting') : t('post')}</button>}
        </div>
        <p className="muted">
          <Link to={kind === 'found' ? '/report?kind=lost' : '/report?kind=found'}>
            {kind === 'found' ? t('switchLost') : t('switchFound')}
          </Link>
        </p>
      </form>
    </section>
  )
}
