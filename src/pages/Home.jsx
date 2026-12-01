import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PageCard from '../components/PageCard'
import ItemRow from '../components/ItemRow'
import { supabase } from '../lib/supabase'
import { ITEM_FIELDS } from '../lib/format'
import { hidesPhoto, signedPhotoMap } from '../lib/photos'

export default function Home() {
  const [kind, setKind] = useState('found')
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [placeId, setPlaceId] = useState('')
  const [date, setDate] = useState('')
  const [categories, setCategories] = useState([])
  const [places, setPlaces] = useState([])
  const [items, setItems] = useState([])
  const [photos, setPhotos] = useState({})
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) return
    supabase.from('categories').select('id, name').order('sort_order').then(({ data, error: lookupError }) => {
      if (lookupError) setError(lookupError.message)
      else setCategories(data || [])
    })
    supabase.from('places').select('id, name').order('sort_order').then(({ data, error: lookupError }) => {
      if (lookupError) setError(lookupError.message)
      else setPlaces(data || [])
    })
  }, [])

  useEffect(() => {
    if (!supabase) return
    let query = supabase
      .from('items')
      .select(ITEM_FIELDS)
      .eq('kind', kind)
      .order('created_at', { ascending: false })

    if (search.trim()) query = query.ilike('title', `%${search.trim()}%`)
    if (categoryId) query = query.eq('category_id', categoryId)
    if (placeId) query = query.eq('place_id', placeId)
    if (date) query = query.eq('happened_on', date)

    let active = true
    query.then(async ({ data, error: listError }) => {
      if (!active) return
      if (listError) {
        setError(listError.message)
        return
      }
      const rows = data || []
      setItems(rows)
      const paths = rows.filter((item) => !hidesPhoto(item)).map((item) => item.photo_path)
      setPhotos(await signedPhotoMap(paths))
    })

    return () => {
      active = false
    }
  }, [kind, search, categoryId, placeId, date])

  return (
    <PageCard title="Lost & Found">
      {!supabase && <p className="error">Supabase is not configured.</p>}
      <input
        type="search"
        placeholder="Search items..."
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <div className="filters">
        <select aria-label="Category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
          <option value="">Category</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>{category.name}</option>
          ))}
        </select>
        <select aria-label="Location" value={placeId} onChange={(event) => setPlaceId(event.target.value)}>
          <option value="">Location</option>
          {places.map((place) => (
            <option key={place.id} value={place.id}>{place.name}</option>
          ))}
        </select>
        <input aria-label="Date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
      </div>
      <div className="switch">
        <button type="button" className={kind === 'found' ? 'active' : ''} onClick={() => setKind('found')}>
          Found items
        </button>
        <button type="button" className={kind === 'lost' ? 'active' : ''} onClick={() => setKind('lost')}>
          Lost reports
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {items.length === 0 && <p className="empty">No items yet.</p>}
      {items.map((item) => (
        <ItemRow key={item.id} item={item} photoUrl={photos[item.photo_path]} />
      ))}
      <Link className="btn" to={kind === 'found' ? '/report?kind=found' : '/report?kind=lost'}>
        {kind === 'found' ? '+ Report found item' : '+ Report lost item'}
      </Link>
    </PageCard>
  )
}
