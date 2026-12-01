import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import PageCard from '../components/PageCard'
import StatusBadge from '../components/StatusBadge'
import { useAuth } from '../auth'
import { supabase } from '../lib/supabase'
import { ITEM_FIELDS, todayInputValue } from '../lib/format'
import { hidesPhoto, removeItemPhoto, signedPhotoMap, uploadItemPhoto } from '../lib/photos'

export default function Admin() {
  const auth = useAuth()
  const location = useLocation()
  const [items, setItems] = useState([])
  const [claims, setClaims] = useState([])
  const [categories, setCategories] = useState([])
  const [places, setPlaces] = useState([])
  const [dropOffs, setDropOffs] = useState([])
  const [photos, setPhotos] = useState({})
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  async function load() {
    const [itemResult, claimResult] = await Promise.all([
      supabase.from('items').select(ITEM_FIELDS).order('created_at', { ascending: false }),
      supabase.from('claims').select(`
        id, status, created_at, user_id, proof,
        profiles!claims_user_id_fkey (name),
        items (id, title, status)
      `).eq('status', 'pending').order('created_at'),
    ])
    if (itemResult.error) throw itemResult.error
    if (claimResult.error) throw claimResult.error
    const rows = itemResult.data || []
    setItems(rows)
    setClaims(claimResult.data || [])
    const adminPhotos = await signedPhotoMap(rows.map((item) => item.photo_path))
    setPhotos(adminPhotos)
  }

  useEffect(() => {
    if (!supabase || auth.profile?.role !== 'admin') return
    let active = true
    Promise.all([
      supabase.from('categories').select('id, name, slug').order('sort_order'),
      supabase.from('places').select('id, name').order('sort_order'),
      supabase.from('drop_off_points').select('id, name').order('sort_order'),
    ]).then(([categoryResult, placeResult, dropResult]) => {
      if (!active) return
      setCategories(categoryResult.data || [])
      setPlaces(placeResult.data || [])
      setDropOffs(dropResult.data || [])
    })
    load()
      .catch((err) => setError(err.message))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [auth.profile])

  if (auth.loading || (auth.session && !auth.profile)) {
    return <PageCard title="Admin dashboard"><p className="empty">Loading…</p></PageCard>
  }
  if (!auth.session) return <Navigate to="/login" replace state={{ next: location.pathname }} />
  if (auth.profile.role !== 'admin') {
    return <PageCard title="Admin dashboard"><p className="empty">Only the security desk can open this page.</p></PageCard>
  }

  const openCount = items.filter((item) => item.status === 'open').length
  const returnedCount = items.filter((item) => item.status === 'returned').length

  async function run(action) {
    setError('')
    try {
      await action()
      await load()
    } catch (err) {
      setError(err.message || 'Something went wrong.')
    }
  }

  return (
    <PageCard title="Admin dashboard">
      <div className="stats">
        <div className="stat"><strong>{openCount}</strong><span>Open</span></div>
        <div className="stat"><strong>{claims.length}</strong><span>Claims</span></div>
        <div className="stat"><strong>{returnedCount}</strong><span>Returned</span></div>
      </div>
      {error && <p className="error">{error}</p>}
      {loading && <p className="empty">Loading…</p>}
      <p className="section-label">Pending claims</p>
      {claims.length === 0 && <p className="empty">No pending claims.</p>}
      {claims.map((claim) => (
        <div className="item-row" key={claim.id}>
          <div className="grow">
            <h3>{claim.items?.title || 'Item'}</h3>
            <p className="muted">{claim.profiles?.name || 'Student'}</p>
            <p className="muted">{claim.proof}</p>
          </div>
          <div className="claim-actions">
            <button className="pill pill-approve" type="button" onClick={() => run(() => supabase.rpc('approve_claim', { p_claim_id: claim.id }))}>
              Approve
            </button>
            <button className="pill pill-reject" type="button" onClick={() => run(() => supabase.rpc('reject_claim', { p_claim_id: claim.id }))}>
              Reject
            </button>
          </div>
        </div>
      ))}

      <p className="section-label">All items</p>
      {items.length === 0 && <p className="empty">No items yet.</p>}
      {items.map((item) => (
        <div key={item.id}>
          <div className="item-row">
            {hidesPhoto(item) || !photos[item.photo_path] ? (
              <span className="thumb placeholder" />
            ) : (
              <img className="thumb" src={photos[item.photo_path]} alt="" />
            )}
            <div className="grow">
              <h3><Link className="title-link" to={`/items/${item.id}`}>{item.title}</Link></h3>
              <p className="muted">{item.places?.name}</p>
            </div>
            <StatusBadge status={item.status} />
          </div>
          <div className="row-actions">
            {item.status !== 'returned' && (
              <button className="pill pill-approve" type="button" onClick={() => run(() => supabase.rpc('mark_returned', { p_item_id: item.id }))}>
                Mark returned
              </button>
            )}
            <button className="pill pill-reject" type="button" onClick={() => setEditing(item)}>Edit</button>
            <button
              className="pill pill-reject"
              type="button"
              onClick={() => {
                if (!window.confirm(`Delete “${item.title}”?`)) return
                run(async () => {
                  const { error: deleteError } = await supabase.from('items').delete().eq('id', item.id)
                  if (deleteError) throw deleteError
                  await removeItemPhoto(item.photo_path)
                })
              }}
            >
              Delete
            </button>
          </div>
          {editing?.id === item.id && (
            <EditItem
              item={item}
              categories={categories}
              places={places}
              dropOffs={dropOffs}
              onCancel={() => setEditing(null)}
              onSaved={() => {
                setEditing(null)
                return load()
              }}
              onError={setError}
            />
          )}
          <hr className="line" />
        </div>
      ))}
    </PageCard>
  )
}

function EditItem({ item, categories, places, dropOffs, onCancel, onSaved, onError }) {
  const [title, setTitle] = useState(item.title)
  const [categoryId, setCategoryId] = useState(String(item.category_id))
  const [placeId, setPlaceId] = useState(String(item.place_id))
  const [dropOffId, setDropOffId] = useState(item.drop_off_id ? String(item.drop_off_id) : '')
  const [happenedOn, setHappenedOn] = useState(item.happened_on)
  const [file, setFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const found = item.kind === 'found'

  async function onSubmit(event) {
    event.preventDefault()
    setSaving(true)
    try {
      const category = categories.find((row) => String(row.id) === categoryId)
      let photoPath = item.photo_path
      if (file) {
        photoPath = await uploadItemPhoto(file, item.posted_by, category?.slug)
      }
      if (found && !photoPath) throw new Error('A found item needs a photo.')
      if (found && !dropOffId) throw new Error('Choose a drop-off point.')
      const { error } = await supabase.from('items').update({
        title: title.trim(),
        category_id: Number(categoryId),
        place_id: Number(placeId),
        happened_on: happenedOn || todayInputValue(),
        drop_off_id: found ? Number(dropOffId) : null,
        photo_path: photoPath,
      }).eq('id', item.id)
      if (error) throw error
      if (file && item.photo_path && item.photo_path !== photoPath) await removeItemPhoto(item.photo_path)
      await onSaved()
    } catch (err) {
      onError(err.message || 'Could not save the item.')
      setSaving(false)
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit}>
      <input value={title} onChange={(event) => setTitle(event.target.value)} />
      <select aria-label="Category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
        {categories.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select>
      <select aria-label="Location" value={placeId} onChange={(event) => setPlaceId(event.target.value)}>
        {places.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select>
      <input type="date" value={happenedOn} onChange={(event) => setHappenedOn(event.target.value)} />
      {found && (
        <select aria-label="Drop-off point" value={dropOffId} onChange={(event) => setDropOffId(event.target.value)}>
          {dropOffs.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select>
      )}
      <label className="photo-well">
        {file ? file.name : 'Tap to replace photo'}
        <input type="file" accept="image/*" onChange={(event) => setFile(event.target.files?.[0] || null)} />
      </label>
      <button className="btn" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
      <button className="pill pill-reject" type="button" onClick={onCancel}>Cancel</button>
    </form>
  )
}
