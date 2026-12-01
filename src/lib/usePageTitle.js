import { useEffect } from 'react'
import { useI18n } from '../i18n'

export function usePageTitle(title) {
  const { t } = useI18n()
  useEffect(() => {
    const name = t('siteName')
    document.title = title ? `${title} · ${name}` : name
  }, [title, t])
}
