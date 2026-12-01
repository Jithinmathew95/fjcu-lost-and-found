import { supabase } from './supabase'

// The stored sample file is a tiny solid red square. This public-domain photo
// (Matthew Paul Argall, released to the public domain) stands in for it.
const REPLACED_PHOTOS = {
  '1fb9d88f-c1c5-41d8-a99c-63ba11b98c77/public/39a8fd30-c227-4f82-a46f-5835e62646be.png': '/samples/black-umbrella.jpg',
}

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

// public/demo/umbrella.jpg is "Folding umbrella 01" by Kritzolina, CC BY-SA 4.0, Wikimedia Commons.
function localPhoto(path) {
  if (REPLACED_PHOTOS[path]) return REPLACED_PHOTOS[path]
  if (path?.startsWith('demo/')) return `/${path}`
  return ''
}

export async function signedPhotoMap(paths) {
  const unique = [...new Set(paths.filter(Boolean))]
  const map = {}
  const remote = []
  for (const path of unique) {
    const local = localPhoto(path)
    if (local) map[path] = local
    else remote.push(path)
  }
  if (!remote.length || !supabase) return map
  const { data, error } = await supabase.storage.from('item-photos').createSignedUrls(remote, 60 * 60)
  if (error || !data) return map
  for (const row of data) {
    if (row.signedUrl && !row.error) map[row.path] = row.signedUrl
  }
  return map
}
