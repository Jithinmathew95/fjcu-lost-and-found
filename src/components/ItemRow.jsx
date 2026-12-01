import { Link } from 'react-router-dom'
import StatusBadge from './StatusBadge'
import { formatWhen } from '../lib/format'
import { hidesPhoto } from '../lib/photos'

export default function ItemRow({ item, photoUrl, meta }) {
  const hidden = hidesPhoto(item)
  return (
    <div className="item-row">
      {hidden || !photoUrl ? (
        <span className="thumb placeholder" aria-hidden="true" />
      ) : (
        <img className="thumb" src={photoUrl} alt="" />
      )}
      <div className="grow">
        <h3>
          <Link className="title-link" to={`/items/${item.id}`}>{item.title}</Link>
        </h3>
        <p className="muted">{meta || `${item.places?.name} · ${formatWhen(item.happened_on)}`}</p>
      </div>
      <StatusBadge status={item.status} />
    </div>
  )
}
