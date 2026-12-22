import { useEffect, useState } from 'react'
import PageBand from '../components/PageBand'
import { useI18n } from '../i18n'
import { useHolidays } from '../holidayContext'
import { usePageTitle } from '../lib/usePageTitle'
import { taipeiStamp } from '../lib/policeText'
import { CALENDAR_SOURCE, MAP_SOURCE, MAP_TILE, POLICE_SOURCE } from '../lib/sources'

function probeMap() {
  return new Promise((resolve, reject) => {
    const image = new Image()
    const timer = window.setTimeout(() => reject(new Error('timeout')), 12000)
    image.onload = () => {
      window.clearTimeout(timer)
      resolve(new Date().toISOString())
    }
    image.onerror = () => {
      window.clearTimeout(timer)
      reject(new Error('map tiles failed'))
    }
    image.src = `${MAP_TILE}?check=${Date.now()}`
  })
}

export default function DataSources() {
  const { t, lang } = useI18n()
  const holidays = useHolidays()
  usePageTitle(t('dataSources'))
  const [police, setPolice] = useState({ status: 'loading', payload: null, error: '' })
  const [map, setMap] = useState({ status: 'loading', fetchedAt: '' })

  function loadPolice() {
    setPolice({ status: 'loading', payload: null, error: '' })
    fetch('/api/police-notices')
      .then(async (response) => {
        const body = await response.json().catch(() => ({}))
        if (!response.ok || !Array.isArray(body.notices)) throw new Error(body.error || t('policeError'))
        setPolice({ status: 'ok', payload: body, error: '' })
      })
      .catch((error) => setPolice({ status: 'error', payload: null, error: error.message || t('policeError') }))
  }

  function loadMap() {
    setMap({ status: 'loading', fetchedAt: '' })
    probeMap()
      .then((fetchedAt) => setMap({ status: 'ok', fetchedAt }))
      .catch(() => setMap({ status: 'error', fetchedAt: '' }))
  }

  useEffect(() => {
    loadPolice()
    loadMap()
  }, [])

  const cards = [
    {
      id: 'police',
      provider: t('policeProvider'),
      usedFor: t('policeUsedFor'),
      url: POLICE_SOURCE.url,
      refresh: t('policeRefresh'),
      sourceTime: police.payload?.fileUpdatedAt ? taipeiStamp(police.payload.fileUpdatedAt, lang) : (police.status === 'ok' ? t('noSourceTime') : '—'),
      fetched: police.payload?.fetchedAt ? taipeiStamp(police.payload.fetchedAt, lang) : '—',
      status: police.status,
      error: police.error,
      onRefresh: loadPolice,
    },
    {
      id: 'calendar',
      provider: t('calendarProvider'),
      usedFor: t('calendarUsedFor'),
      url: `${CALENDAR_SOURCE.urlEn} · ${CALENDAR_SOURCE.urlZh}`,
      links: [CALENDAR_SOURCE.urlEn, CALENDAR_SOURCE.urlZh],
      refresh: t('calendarRefresh'),
      sourceTime: t('noSourceTime'),
      fetched: holidays.fetchedAt ? taipeiStamp(holidays.fetchedAt, lang) : '—',
      status: holidays.status,
      error: holidays.status === 'error' ? t('holidayUnavailable') : '',
      onRefresh: () => holidays.refresh(),
    },
    {
      id: 'map',
      provider: t('mapProvider'),
      usedFor: t('mapUsedFor'),
      url: MAP_SOURCE.url,
      refresh: t('mapRefresh'),
      sourceTime: t('noSourceTime'),
      fetched: map.fetchedAt ? taipeiStamp(map.fetchedAt, lang) : '—',
      status: map.status,
      error: map.status === 'error' ? t('mapError') : '',
      onRefresh: loadMap,
    },
  ]

  return (
    <>
      <PageBand title={t('dataSources')} intro={t('dataSourcesIntro')} />
      <div className="wrap section">
        <div className="source-grid">
          {cards.map((card) => (
            <article className="panel" key={card.id}>
              <h2>{card.provider}</h2>
              <p><strong>{t('usedFor')}</strong> {card.usedFor}</p>
              <p className="source-url">
                <strong>{t('sourceUrl')}</strong>{' '}
                {(card.links || [card.url]).map((url) => (
                  <a key={url} href={url.replace('{year}', '2026')} target="_blank" rel="noreferrer">{url}</a>
                ))}
              </p>
              <p><strong>{t('keyNeeded')}</strong> {t('keyNo')}</p>
              <p><strong>{t('refreshEvery')}</strong> {card.refresh}</p>
              <p><strong>{t('sourceTime')}</strong> {card.sourceTime}</p>
              <p><strong>{t('lastFetched')}</strong> {card.fetched}</p>
              <p>
                <strong>{t('sourceStatus')}</strong>{' '}
                <span className={card.status === 'ok' ? 'pill pill-open' : card.status === 'error' ? 'pill pill-claimed' : 'pill pill-checking'}>
                  {card.status === 'ok' ? t('statusOk') : card.status === 'error' ? t('statusError') : t('statusLoading')}
                </span>
              </p>
              {card.error && card.status === 'error' && <p className="error">{card.error}</p>}
              <button className="ghost" type="button" onClick={card.onRefresh}>{t('refresh')}</button>
            </article>
          ))}
        </div>
      </div>
    </>
  )
}
