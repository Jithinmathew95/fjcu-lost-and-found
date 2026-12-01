import { useEffect, useState } from 'react'
import { useI18n } from '../../i18n'
import { supabase } from '../../lib/supabase'
import { uploadItemPhoto } from '../../lib/photos'

const EMPTY = { title_en: '', title_zh: '', body_en: '', body_zh: '', published: true, photo_path: null }

export default function NoticesEditor() {
  const { t } = useI18n()
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')

  function load() {
    supabase.from('notices').select('id, title_en, title_zh, body_en, body_zh, published, photo_path').order('created_at', { ascending: false }).then(({ data }) => setRows(data || []))
  }

  useEffect(load, [])

  function update(key, value) {
    setForm({ ...form, [key]: value })
  }

  async function save(event) {
    event.preventDefault()
    setError('')
    try {
      let photoPath = form.photo_path
      if (file) {
        const { data: userData } = await supabase.auth.getUser()
        photoPath = await uploadItemPhoto(file, userData.user.id, 'other')
      }
      const payload = { ...form, photo_path: photoPath }
      const result = form.id
        ? await supabase.from('notices').update(payload).eq('id', form.id)
        : await supabase.from('notices').insert(payload)
      if (result.error) throw result.error
      setForm(EMPTY)
      setFile(null)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div>
      <h1>{t('notices')}</h1>
      {error && <p className="error">{error}</p>}
      <form className="stack panel" onSubmit={save}>
        <input placeholder={t('titleEn')} value={form.title_en} onChange={(event) => update('title_en', event.target.value)} required />
        <input placeholder={t('titleZh')} value={form.title_zh} onChange={(event) => update('title_zh', event.target.value)} required />
        <textarea placeholder={t('bodyEn')} value={form.body_en} onChange={(event) => update('body_en', event.target.value)} required />
        <textarea placeholder={t('bodyZh')} value={form.body_zh} onChange={(event) => update('body_zh', event.target.value)} required />
        <label className="check"><input type="checkbox" checked={form.published} onChange={(event) => update('published', event.target.checked)} /><span>{t('publish')}</span></label>
        <input type="file" accept="image/*" onChange={(event) => setFile(event.target.files?.[0] || null)} />
        <button className="btn" type="submit">{form.id ? t('save') : t('addNotice')}</button>
      </form>
      {rows.map((row) => (
        <article className="panel" key={row.id}>
          <h2>{row.title_en} / {row.title_zh}</h2>
          <button className="ghost" type="button" onClick={() => setForm(row)}>{t('edit')}</button>
          <button className="pill pill-reject" type="button" onClick={async () => {
            await supabase.from('notices').delete().eq('id', row.id)
            load()
          }}>{t('delete')}</button>
        </article>
      ))}
    </div>
  )
}
