import { Link } from 'react-router-dom'
import StatusBadge from './StatusBadge'
import { useI18n } from '../i18n'
import { formatWhen, localizedName } from '../lib/format'
import { hidesPhoto } from '../lib/photos'

const ICONS = {
  electronics: 'M4 7h16v10H4z M8 17v2h8v-2',
  bags: 'M7 8h10l1 12H6z M9 8V6a3 3 0 0 1 6 0v2',
  wallets: 'M4 8h16v8H4z M4 11h16',
  keys: 'M8 12a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm3-3h8l-2 2 2 2',
  id_cards: 'M4 6h16v12H4z M8 10h6 M8 13h4',
  water_bottles: 'M10 3h4v3l1 2v12H9V8l1-2z',
  umbrellas: 'M4 10a8 8 0 0 1 16 0H4zm8 0v8a2 2 0 0 1-4 0',
  clothing: 'M8 6l4 3 4-3 4 3-3 3v8H7v-8L4 9z',
  books: 'M5 5h6v14H5z M13 5h6v14h-6z',
  other: 'M12 4l2 5h5l-4 3 2 5-5-3-5 3 2-5-4-3h5z',
}

export default function ItemCard({ item, photoUrl, layout = 'grid', label, reason, parts = false }) {
  const { t, lang } = useI18n()
  const place = localizedName(item.places, lang)
  const when = formatWhen(item.happened_on, lang)
  const where = item.kind === 'found' ? t('foundAt') : t('lostAt')
  const showPhoto = Boolean(photoUrl) && !hidesPhoto(item)
  const icon = ICONS[item.categories?.slug] || ICONS.other
  return (
    <Link className={`item-card ${layout}`} to={`/items/${item.id}`}>
      <span className="item-photo">
        {showPhoto ? <img src={photoUrl} alt="" /> : (
          <svg viewBox="0 0 24 24" fill="none" stroke="#1b2838" strokeWidth="1.6" aria-hidden="true">
            <path d={icon} />
          </svg>
        )}
      </span>
      <span className="item-copy">
        {label && <span className="match-label">{label}</span>}
        <span className="item-title-row">
          <strong>{item.title}</strong>
          <StatusBadge status={item.status} />
        </span>
        {reason || parts ? (
          <>
            <span className="muted">{place}</span>
            <span className="muted">{when}</span>
            {reason && <span className="match-reason">{reason}</span>}
          </>
        ) : (
          <span className="muted">{where} {place} · {when}</span>
        )}
      </span>
    </Link>
  )
}
