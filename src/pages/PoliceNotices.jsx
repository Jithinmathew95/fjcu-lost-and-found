import { useEffect, useMemo, useState } from 'react'
import PageBand from '../components/PageBand'
import { SkeletonLines } from '../components/Skeleton'
import { useI18n } from '../i18n'
import { usePageTitle } from '../lib/usePageTitle'
import { POLICE_FILTERS, displayNoticeText, isCashOnly, matchesFilter, noticeAgeDays, noticeItemText, shortStation, taipeiStamp } from '../lib/policeText'

const PAGE_SIZE = 20

export default function PoliceNotices() {
  const { t, lang } = useI18n()
  usePageTitle(t('policeTitle'))
  const [payload, setPayload] = useState(null)
  const [status, setStatus] = useState('loading')
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState([])
  const [hideCash, setHideCash] = useState(true)
  const [page, setPage] = useState(1)
  const [slow, setSlow] = useState(false)

  function load() {
    setStatus('loading')
    setPayload(null)
    setSlow(false)
    fetch('/api/police-notices')
      .then(async (response) => {
        const body = await response.json().catch(() => ({}))
        if (!response.ok || !Array.isArray(body.notices)) throw new Error(body.error || t('policeError'))
        setPayload(body)
        setStatus('ok')
      })
      .catch(() => setStatus('error'))
  }

  useEffect(load, [])

  useEffect(() => {
    if (status !== 'loading') return undefined
    const timer = window.setTimeout(() => setSlow(true), 8000)
    return () => window.clearTimeout(timer)
  }, [status])

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return (payload?.notices || []).filter((notice) => {
      if (hideCash && isCashOnly(notice.text)) return false
      if (filters.length && !filters.some((id) => {
        const filter = POLICE_FILTERS.find((item) => item.id === id)
        return filter && matchesFilter(notice, filter)
      })) return false
      if (!needle) return true
      const haystack = [notice.receipt, notice.station, notice.place, notice.text, noticeItemText(notice.text)].join(' ').toLowerCase()
      return haystack.includes(needle)
    })
  }, [payload, query, filters, hideCash])

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const current = Math.min(page, pages)
  const slice = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  const fileAge = noticeAgeDays(payload?.fileUpdatedAt)
  const stale = fileAge != null && fileAge > 3

  function toggle(id) {
    setPage(1)
    setFilters((currentFilters) => (
      currentFilters.includes(id) ? currentFilters.filter((item) => item !== id) : [...currentFilters, id]
    ))
  }

  return (
    <>
      <PageBand title={t('policeTitle')} intro={t('policeIntro')} />
      <div className="wrap section">
        {status === 'loading' && (
          <div>
            <p role="status">{t('policeLoading')}</p>
            <SkeletonLines count={6} />
            {slow && <p className="muted" role="status">{t('policeStillLoading')}</p>}
          </div>
        )}
        {status === 'error' && (
          <p className="error" role="alert">
            {t('policeError')}{' '}
            <button className="ghost" type="button" onClick={load}>{t('retry')}</button>
          </p>
        )}
        {status === 'ok' && (
          <>
            <p className="source-line">
              {t('policeStatus')
                .replace('{file}', taipeiStamp(payload.fileUpdatedAt, lang))
                .replace('{notice}', taipeiStamp(payload.newestNoticeAt, lang))
                .replace('{time}', taipeiStamp(payload.fetchedAt, lang))}
            </p>
            {stale && (
              <p className="warn-note" role="status">
                {t('policeStale').replace('{date}', taipeiStamp(payload.fileUpdatedAt, lang))}
              </p>
            )}
            <div className="police-controls">
              <label className="field police-search">
                <span>{t('policeSearch')}</span>
                <input
                  value={query}
                  onChange={(event) => { setQuery(event.target.value); setPage(1) }}
                />
              </label>
              <label className="check-line">
                <input type="checkbox" checked={hideCash} onChange={(event) => { setHideCash(event.target.checked); setPage(1) }} />
                {t('hideCash')}
              </label>
            </div>
            <div className="police-filters">
              {POLICE_FILTERS.map((filter) => (
                <button
                  className="ghost"
                  type="button"
                  key={filter.id}
                  aria-pressed={filters.includes(filter.id)}
                  onClick={() => toggle(filter.id)}
                >
                  {lang === 'zh' ? filter.zh : filter.en}
                </button>
              ))}
            </div>
            {slice.length === 0 && <p className="empty">{t('noItems')}</p>}
            <div className="police-grid">
              {slice.map((notice) => (
                <article className="panel police-card" key={notice.receipt}>
                  <p className="muted">{t('dateFound')}: {taipeiStamp(notice.foundAt, lang)}</p>
                  <h2>{displayNoticeText(notice.text) || notice.text}</h2>
                  <p>{t('place')}: {notice.place}</p>
                  <p title={notice.station}>{t('policeStation')}: {shortStation(notice.station, t('xinzhuangPrecinct'))}</p>
                  <p className="muted">{t('receipt')}: {notice.receipt}</p>
                </article>
              ))}
            </div>
            <div className="pager">
              <button className="ghost" type="button" disabled={current <= 1} onClick={() => setPage(current - 1)}>{t('previous')}</button>
              <span>{t('page')} {current} / {pages}</span>
              <button className="ghost" type="button" disabled={current >= pages} onClick={() => setPage(current + 1)}>{t('next')}</button>
            </div>
          </>
        )}
      </div>
    </>
  )
}
