import { supabase } from './supabase'

export function hidesPhoto(item) {
  if (!item) return false
  return item.categories?.slug === 'id_cards' || item.photo_path?.includes('/id/')
}

export async function uploadItemPhoto(file, userId, categorySlug) {
  const folder = categorySlug === 'id_cards' ? 'id' : 'public'
  const rawExt = file.name.includes('.') ? file.name.split('.').pop() : 'jpg'
  const ext = rawExt.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
  const path = `${userId}/${folder}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('item-photos').upload(path, file, {
    contentType: file.type || 'image/jpeg',
    upsert: false,
  })
  if (error) throw error
  return path
}

export async function removeItemPhoto(path) {
  if (!path) return
  await supabase.storage.from('item-photos').remove([path])
}

export async function signedPhotoMap(paths) {
  const unique = [...new Set(paths.filter(Boolean))]
  if (!unique.length || !supabase) return {}
  const { data, error } = await supabase.storage.from('item-photos').createSignedUrls(unique, 60 * 60)
  if (error || !data) return {}
  const map = {}
  for (const row of data) {
    if (row.signedUrl && !row.error) map[row.path] = row.signedUrl
  }
  return map
}
