import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { useAuth } from '../../auth'
import { useI18n } from '../../i18n'
import { supabase } from '../../lib/supabase'
import { localizedName } from '../../lib/format'

export default function QrPage() {
  const auth = useAuth()
  const { t, lang } = useI18n()
  const [offices, setOffices] = useState([])
  const [items, setItems] = useState([])
  const [posters, setPosters] = useState({})
  const [labels, setLabels] = useState({})

  useEffect(() => {
    let officeQuery = supabase.from('drop_off_points').select('id, name, name_zh').order('sort_order')
    let itemQuery = supabase.from('items').select('id, title, drop_off_id').eq('kind', 'found').eq('is_demo', false).order('created_at', { ascending: false }).limit(40)
    if (auth.profile?.role === 'desk') {
      officeQuery = officeQuery.eq('id', auth.profile.desk_office_id)
      itemQuery = itemQuery.eq('drop_off_id', auth.profile.desk_office_id)
    }
    officeQuery.then(async ({ data }) => {
      const rows = data || []
      setOffices(rows)
      const images = {}
      for (const office of rows) {
        images[office.id] = await QRCode.toDataURL(`${window.location.origin}/report?kind=found&office=${office.id}`)
      }
      setPosters(images)
    })
    itemQuery.then(async ({ data }) => {
      const rows = data || []
      setItems(rows)
      const images = {}
      for (const item of rows) images[item.id] = await QRCode.toDataURL(`${window.location.origin}/items/${item.id}`)
      setLabels(images)
    })
  }, [auth.profile])

  function printNode(node) {
    const frame = window.open('', '_blank')
    frame.document.write(`<html><body>${node.outerHTML}</body></html>`)
    frame.document.close()
    frame.focus()
    frame.print()
  }

  return (
    <div>
      <h1>{t('qr')}</h1>
      {offices.map((office) => (
        <article className="panel" key={office.id} id={`poster-${office.id}`}>
          <h2>{localizedName(office, lang)}</h2>
          {posters[office.id] && <img src={posters[office.id]} alt="" width="180" />}
          <p>{t('report')}</p>
          <button className="ghost" type="button" onClick={() => printNode(document.getElementById(`poster-${office.id}`))}>{t('printPoster')}</button>
        </article>
      ))}
      <h2>{t('items')}</h2>
      {items.map((item) => (
        <article className="panel" key={item.id} id={`label-${item.id}`}>
          <p>{item.title}</p>
          {labels[item.id] && <img src={labels[item.id]} alt="" width="120" />}
          <button className="ghost" type="button" onClick={() => printNode(document.getElementById(`label-${item.id}`))}>{t('printLabel')}</button>
        </article>
      ))}
    </div>
  )
}
