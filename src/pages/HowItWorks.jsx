import { useMemo, useState } from 'react'
import { faq } from '../i18n/dictionaries'
import { useI18n } from '../i18n'

export default function HowItWorks() {
  const { t, lang } = useI18n()
  const [query, setQuery] = useState('')
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (faq[lang] || faq.en).filter(([question, answer]) => !needle || `${question} ${answer}`.toLowerCase().includes(needle))
  }, [lang, query])

  return (
    <div className="wrap section">
      <p className="kicker">{t('howLabel')}</p>
      <h1>{t('howTitle')}</h1>
      <div className="steps">
        {['step1', 'step2', 'step3'].map((key, index) => (
          <article key={key}><p className="step-no">0{index + 1}</p><h2>{t(key)}</h2><p>{t(`${key}Text`)}</p></article>
        ))}
      </div>
      <div className="prose">
      <h2>{t('rulesTitle')}</h2>
      <p>{lang === 'zh'
        ? '只有待領的拾獲可以認領。認領需要一段證明，並勾選領取時會出示學生證。核准後物品改為認領中，同一物品的其他待審認領會被拒絕。拒絕後物品仍是待領。標為已歸還後，核准的認領成為已領取。'
        : 'Only an open found item can be claimed. A claim needs a proof description and the promise to show a student ID. Approving a claim marks the item Claimed and rejects other pending claims on it. Rejecting a claim leaves the item Open. Marking it returned sets the approved claim to Collected.'}</p>
      <h2>{t('bringTitle')}</h2>
      <p>{lang === 'zh'
        ? '帶學生證到物品頁寫明的辦公室，並在你預約的開放時間內前往。'
        : 'Bring your student ID to the office named on the item, during the pick-up time you booked.'}</p>
      </div>
      <h2>{t('faqTitle')}</h2>
      <label className="field">
        <span>{t('faqSearch')}</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="faq">
        {rows.map(([question, answer]) => (
          <details key={question}><summary>{question}</summary><p>{answer}</p></details>
        ))}
      </div>
    </div>
  )
}
