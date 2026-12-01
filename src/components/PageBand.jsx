import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'

export default function PageBand({ title, intro }) {
  const { t } = useI18n()
  return (
    <div className="page-band">
      <div className="wrap">
        <p className="crumbs">
          <Link to="/">{t('home')}</Link>
          <span aria-hidden="true"> / </span>
          <span>{title}</span>
        </p>
        <h1>{title}</h1>
        {intro ? <p>{intro}</p> : null}
      </div>
    </div>
  )
}
