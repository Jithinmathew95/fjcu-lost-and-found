import { Link } from 'react-router-dom'
import CategoryIcon from './CategoryIcon'
import StatusBadge from './StatusBadge'
import { useI18n } from '../i18n'
import { formatWhen, localizedName } from '../lib/format'
import { hidesPhoto } from '../lib/photos'

export default function ItemCard({ item, photoUrl, layout = 'grid', label, reason, parts = false, status, note, footer }) {
  const { t, lang } = useI18n()
  const place = localizedName(item.places, lang)
  const when = formatWhen(item.happened_on, lang)
  const where = item.kind === 'found' ? t('foundAt') : t('lostAt')
  const showPhoto = Boolean(photoUrl) && !hidesPhoto(item)
  return (
    <article className={`item-card ${layout}`}>
      <Link className="item-card-link" to={`/items/${item.id}`}>
        <span className="item-photo">
          {showPhoto ? <img src={photoUrl} alt="" /> : <CategoryIcon slug={item.categories?.slug} />}
        </span>
        <span className="item-copy">
          {label && <span className="match-label">{label}</span>}
          <span className="item-title-row">
            <strong>{item.title}</strong>
            <StatusBadge status={status || item.status} />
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
          {note}
        </span>
      </Link>
      {footer ? <div className="item-extra">{footer}</div> : null}
    </article>
  )
}
