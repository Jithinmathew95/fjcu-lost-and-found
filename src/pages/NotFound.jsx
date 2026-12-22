import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { usePageTitle } from '../lib/usePageTitle'

export default function NotFound() {
  const { t } = useI18n()
  usePageTitle(t('pageNotFound'))
  return (
    <div className="wrap section">
      <section className="panel narrow">
        <h1>{t('pageNotFound')}</h1>
        <p>{t('pageNotFoundText')}</p>
        <p><Link className="btn" to="/">{t('backHome')}</Link></p>
      </section>
    </div>
  )
}
