import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import MiniMap from '../components/MiniMap'
import { SkeletonLines } from '../components/Skeleton'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { todayInputValue, localizedName } from '../lib/format'
import { removeItemPhoto, uploadItemPhoto } from '../lib/photos'
import { preloadTagger, suggestFromPhoto } from '../lib/tagPhoto'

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
  const [previews, setPreviews] = useState([])
  const [title, setTitle] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [placeId, setPlaceId] = useState('')
  const [officeId, setOfficeId] = useState(presetOffice)
  const [happenedOn, setHappenedOn] = useState(todayInputValue())
  const [pin, setPin] = useState(null)
  const [hint, setHint] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const titleDirty = useRef(false)
  const categoryDirty = useRef(false)
  const requestRef = useRef(0)
  const analysedKey = useRef('')

  useEffect(() => { preloadTagger() }, [])

  useEffect(() => {
    if (!supabase) return
    supabase.from('categories').select('id, name, name_zh, slug').order('sort_order').then(({ data }) => setCategories(data || []))
    supabase.from('places').select('id, name, name_zh, latitude, longitude').order('sort_order').then(({ data }) => setPlaces(data || []))
    supabase.from('drop_off_points').select('id, name, name_zh').order('sort_order').then(({ data }) => setOffices(data || []))
  }, [])

  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file))
    setPreviews(urls)
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [files])

  useEffect(() => {
    if (hint?.kind !== 'match' || categoryDirty.current) return
    const match = categories.find((row) => row.slug === hint.slug)
    if (match) setCategoryId(String(match.id))
  }, [categories, hint])

  if (auth.loading) return <div className="wrap section"><SkeletonLines count={5} /></div>
  if (!auth.session) return <Navigate to="/login" replace state={{ next: `${location.pathname}${location.search}` }} />

  const category = categories.find((row) => String(row.id) === categoryId)
  const place = places.find((row) => String(row.id) === placeId)
  const suggestedCategory = categories.find((row) => row.slug === hint?.slug)

  async function onFiles(event) {
    const next = [...files, ...Array.from(event.target.files || [])].slice(0, 3)
    setFiles(next)
    event.target.value = ''
    const file = next[0]
    if (!file) return
    const key = `${file.name}:${file.size}:${file.lastModified}`
    if (analysedKey.current === key) return
    analysedKey.current = key
    const requestId = requestRef.current + 1
    requestRef.current = requestId
    setHint({ kind: 'working' })
    const suggestion = await suggestFromPhoto(file)
    if (requestRef.current !== requestId) return
    if (!suggestion) {
      setHint({ kind: 'none' })
      if (!titleDirty.current) setTitle('')
      if (!categoryDirty.current) setCategoryId('')
      return
    }
    setHint({ kind: 'match', label: suggestion.label, slug: suggestion.slug })
    if (!titleDirty.current) setTitle(suggestion.title)
    if (!categoryDirty.current) {
      const match = categories.find((row) => row.slug === suggestion.slug)
      if (match) setCategoryId(String(match.id))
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
    <div className="wrap section">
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
                {previews[0] ? <img src={previews[0]} alt="" /> : t('addPhoto')}
                <input type="file" accept="image/*" multiple onChange={onFiles} />
              </label>
              <p className="muted">{t('photoCount').replace('{n}', String(files.length))}</p>
              {hint?.kind === 'working' && <p className="suggestion">{t('analysing')}</p>}
              {hint?.kind === 'match' && (
                <p className="suggestion">
                  {t('looksLike')} <strong>{hint.label}</strong>
                  {suggestedCategory ? <> → <strong>{localizedName(suggestedCategory, lang)}</strong></> : null}
                </p>
              )}
              {hint?.kind === 'none' && <p className="empty">{t('noSuggestion')}</p>}
            </>
          )}
          {step === 2 && (
            <>
              <label className="field">
                <span>{t('itemName')}</span>
                <input value={title} onChange={(event) => { titleDirty.current = true; setTitle(event.target.value) }} />
              </label>
              <label className="field">
                <span>{t('category')}</span>
                <select value={categoryId} onChange={(event) => { categoryDirty.current = true; setCategoryId(event.target.value) }}>
                  <option value="">{t('any')}</option>
                  {categories.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}
                </select>
              </label>
              <label className="field">
                <span>{kind === 'found' ? t('foundAt') : t('lostAt')}</span>
                <select value={placeId} onChange={(event) => setPlaceId(event.target.value)}>
                  <option value="">{t('any')}</option>
                  {places.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}
                </select>
              </label>
              <label className="field">
                <span>{kind === 'found' ? t('dateFound') : t('dateLost')}</span>
                <input type="date" value={happenedOn} onChange={(event) => setHappenedOn(event.target.value)} />
              </label>
            </>
          )}
          {step === 3 && (
            <>
              {kind === 'found' && (
                <label className="field">
                  <span>{t('dropOff')}</span>
                  <select value={officeId} onChange={(event) => setOfficeId(event.target.value)}>
                    <option value="">{t('any')}</option>
                    {offices.map((row) => <option key={row.id} value={row.id}>{localizedName(row, lang)}</option>)}
                  </select>
                </label>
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
    </div>
  )
}
