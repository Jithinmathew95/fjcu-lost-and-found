import { useMemo, useState } from 'react'
import { faq } from '../i18n/dictionaries'
import PageBand from '../components/PageBand'
import { useI18n } from '../i18n'
import { usePageTitle } from '../lib/usePageTitle'

const STEP_ICONS = [
  'M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm8 2l-4.2-4.2',
  'M7 4h8l4 4v12H7z M11 12h6 M11 16h4',
  'M4 10l8-6 8 6v9H4z M10 19v-5h4v5',
]
const RULE_ICONS = [
  'M8 11V8a4 4 0 0 1 8 0v3 M6 11h12v9H6z',
  'M6 5h9l3 3v11H6z M9 13h6 M9 16h4',
  'M4 7h16v10H4z M8 11h5 M8 14h3',
  'M5 12l4 4 10-10',
]

export default function HowItWorks() {
  const { t, lang } = useI18n()
  usePageTitle(t('how'))
  const [query, setQuery] = useState('')
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (faq[lang] || faq.en).filter(([question, answer]) => !needle || `${question} ${answer}`.toLowerCase().includes(needle))
  }, [lang, query])

  return (
    <>
      <PageBand title={t('howTitle')} intro={t('howIntro')} />
      <div className="wrap section">
        <div className="steps">
          {['step1', 'step2', 'step3'].map((key, index) => (
            <article className="step-card" key={key}>
              <span className="step-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="#1b2838" strokeWidth="1.6" aria-hidden="true"><path d={STEP_ICONS[index]} /></svg>
              </span>
              <p className="step-no">0{index + 1}</p>
              <h2>{t(key)}</h2>
              <p>{t(`${key}Text`)}</p>
            </article>
          ))}
        </div>
        <section className="block-gap">
          <h2>{t('rulesTitle')}</h2>
          <ul className="rule-list">
            {['rule1', 'rule2', 'rule3', 'rule4'].map((key, index) => (
              <li key={key}>
                <span className="step-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="#1b2838" strokeWidth="1.6" aria-hidden="true"><path d={RULE_ICONS[index]} /></svg>
                </span>
                <div>
                  <h3>{t(key)}</h3>
                  <p className="muted">{t(`${key}Text`)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className="block-gap prose">
          <h2>{t('bringTitle')}</h2>
          <p>{lang === 'zh'
            ? '帶學生證到物品頁寫明的辦公室，並在你預約的開放時間內前往。'
            : 'Bring your student ID to the office named on the item, during the pick-up time you booked.'}</p>
        </section>
        <section className="block-gap" id="questions">
          <h2>{t('faqTitle')}</h2>
          <label className="field">
            <span>{t('faqSearch')}</span>
            <input placeholder={t('faqPlaceholder')} value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <div className="faq">
            {rows.map(([question, answer]) => (
              <details key={question}><summary>{question}</summary><p>{answer}</p></details>
            ))}
          </div>
        </section>
      </div>
    </>
  )
}
