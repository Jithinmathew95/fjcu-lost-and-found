import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import PageCard from '../components/PageCard'
import { useAuth } from '../auth'
import { supabase } from '../lib/supabase'
import { todayInputValue } from '../lib/format'
import { removeItemPhoto, uploadItemPhoto } from '../lib/photos'

export default function Report() {
  const auth = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const kind = params.get('kind') === 'lost' ? 'lost' : 'found'
  const [categories, setCategories] = useState([])
  const [places, setPlaces] = useState([])
  const [dropOffs, setDropOffs] = useState([])
  const [title, setTitle] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [placeId, setPlaceId] = useState('')
  const [dropOffId, setDropOffId] = useState('')
  const [happenedOn, setHappenedOn] = useState(todayInputValue())
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!supabase) return
    supabase.from('categories').select('id, name, slug').order('sort_order').then(({ data }) => setCategories(data || []))
    supabase.from('places').select('id, name').order('sort_order').then(({ data }) => setPlaces(data || []))
    supabase.from('drop_off_points').select('id, name').order('sort_order').then(({ data }) => setDropOffs(data || []))
  }, [])

  if (auth.loading) return <PageCard title="Report"><p className="empty">Loading…</p></PageCard>
  if (!auth.session) {
    return <Navigate to="/login" replace state={{ next: `${location.pathname}${location.search}` }} />
  }

  const category = categories.find((row) => String(row.id) === categoryId)
  const dateLabel = kind === 'found' ? 'Date found' : 'Date lost'
  const placeLabel = kind === 'found' ? 'Found at' : 'Lost at'

  function onFile(event) {
    const next = event.target.files?.[0]
    setFile(next || null)
    setPreview(next ? URL.createObjectURL(next) : '')
  }

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    if (!title.trim()) {
      setError('Enter the item name.')
      return
    }
    if (!categoryId || !placeId || !happenedOn) {
      setError('Choose a category, a place, and a date.')
      return
    }
    if (kind === 'found' && !file) {
      setError('Add a photo of the found item.')
      return
    }
    if (kind === 'found' && !dropOffId) {
      setError('Choose where the item was turned in.')
      return
    }

    setSaving(true)
    let photoPath = null
    try {
      if (file) {
        photoPath = await uploadItemPhoto(file, auth.session.user.id, category?.slug)
      }
      const { error: insertError } = await supabase.from('items').insert({
        kind,
        title: title.trim(),
        category_id: Number(categoryId),
        place_id: Number(placeId),
        happened_on: happenedOn,
        drop_off_id: kind === 'found' ? Number(dropOffId) : null,
        photo_path: photoPath,
        status: 'open',
        posted_by: auth.session.user.id,
      })
      if (insertError) throw insertError
      navigate('/')
    } catch (err) {
      if (photoPath) await removeItemPhoto(photoPath)
      setError(err.message || 'Could not post the item.')
      setSaving(false)
    }
  }

  return (
    <PageCard title={kind === 'found' ? 'Report found item' : 'Report lost item'}>
      <form className="stack" onSubmit={onSubmit}>
        <label className="photo-well">
          {preview ? <img src={preview} alt="Selected item" /> : 'Tap to add photo'}
          <input type="file" accept="image/*" onChange={onFile} />
        </label>
        <input placeholder="Item name" value={title} onChange={(event) => setTitle(event.target.value)} />
        <select aria-label="Category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
          <option value="">Category</option>
          {categories.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select>
        <select aria-label={placeLabel} value={placeId} onChange={(event) => setPlaceId(event.target.value)}>
          <option value="">{placeLabel}</option>
          {places.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select>
        <label className="field">
          <span>{dateLabel}</span>
          <input type="date" value={happenedOn} onChange={(event) => setHappenedOn(event.target.value)} />
        </label>
        {kind === 'found' && (
          <select aria-label="Drop-off point" value={dropOffId} onChange={(event) => setDropOffId(event.target.value)}>
            <option value="">Drop-off point</option>
            {dropOffs.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select>
        )}
        {error && <p className="error">{error}</p>}
        <button className="btn" type="submit" disabled={saving}>{saving ? 'Posting…' : 'Post item'}</button>
        <p className="muted">
          <Link to={kind === 'found' ? '/report?kind=lost' : '/report?kind=found'}>
            {kind === 'found' ? 'I lost something instead' : 'I found something instead'}
          </Link>
        </p>
      </form>
    </PageCard>
  )
}
