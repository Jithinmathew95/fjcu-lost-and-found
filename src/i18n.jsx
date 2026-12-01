import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { dictionaries } from './i18n/dictionaries'

const I18nContext = createContext(null)

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem('fjcu-lang') === 'zh' ? 'zh' : 'en')

  useEffect(() => {
    localStorage.setItem('fjcu-lang', lang)
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en'
  }, [lang])

  const value = useMemo(() => ({
    lang,
    setLang(next) {
      setLangState(next === 'zh' ? 'zh' : 'en')
    },
    t(key) {
      return dictionaries[lang][key] || dictionaries.en[key] || key
    },
  }), [lang])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  return useContext(I18nContext)
}
