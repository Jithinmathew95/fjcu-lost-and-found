import { Link } from 'react-router-dom'
import StatusBadge from './StatusBadge'
import { useI18n } from '../i18n'
import { formatWhen, localizedName } from '../lib/format'

export default function ItemCard({ item, photoUrl, layout = 'grid' }) {
  const { t, lang } = useI18n()
  const place = localizedName(item.places, lang)
  const when = formatWhen(item.happened_on, lang)
  const where = item.kind === 'found' ? t('foundAt') : t('lostAt')
  return (
    <Link className={`item-card ${layout}`} to={`/items/${item.id}`}>
      <span className="item-photo">
        {photoUrl ? <img src={photoUrl} alt="" /> : <span>{item.categories?.slug === 'id_cards' ? t('photoHidden') : ''}</span>}
      </span>
      <span className="item-copy">
        <span className="item-title-row">
          <strong>{item.title}</strong>
          <StatusBadge status={item.status} />
        </span>
        <span className="muted">{where} {place} · {when}</span>
      </span>
    </Link>
  )
}
