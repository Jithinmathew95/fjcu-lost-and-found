import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'
import { localizedName } from '../lib/format'
import { HolidayFallback, HoursBadge, NextPublicHoliday } from './OfficeStatus'

const PAGE_TITLES = {
  '/': 'home',
  '/found': 'foundItems',
  '/lost': 'lostReports',
  '/offices': 'offices',
  '/how-it-works': 'how',
  '/about': 'about',
  '/notices': 'notices',
  '/map': 'map',
  '/police-notices': 'policeTitle',
  '/data-sources': 'dataSources',
  '/login': 'login',
  '/signup': 'signup',
  '/forgot-password': 'forgotPassword',
  '/reset-password': 'resetPassword',
  '/report': 'report',
  '/dashboard': 'dashboard',
  '/profile': 'profile',
  '/notifications': 'notifications',
  '/admin': 'backOffice',
}

function ScrollMemory() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const positions = useRef(new Map())
  const previousPath = useRef(null)

  useLayoutEffect(() => {
    const previous = history.scrollRestoration
    history.scrollRestoration = 'manual'
    return () => {
      history.scrollRestoration = previous
    }
  }, [])

  useLayoutEffect(() => {
    const key = location.key
    const pathChanged = previousPath.current !== location.pathname
    previousPath.current = location.pathname
    let timer = 0

    let follow = false
    function remember() {
      if (follow) return
      positions.current.set(key, window.scrollY)
    }

    const hasHash = location.hash.length > 1
    const saved = positions.current.has(key)

    function scrollToHash() {
      let id = location.hash.slice(1)
      try {
        id = decodeURIComponent(id)
      } catch {
        /* keep the raw hash */
      }
      const scrollToSection = () => {
        const target = document.getElementById(id)
        if (!target) return false
        target.scrollIntoView()
        remember()
        return true
      }
      if (!scrollToSection()) {
        window.scrollTo(0, 0)
        let tries = 0
        const retry = () => {
          tries += 1
          if (scrollToSection() || tries >= 20) return
          timer = window.setTimeout(retry, 50)
        }
        timer = window.setTimeout(retry, 50)
      }
    }

    const stopFollow = () => { follow = false }
    if (navigationType === 'POP' && saved) {
      const y = positions.current.get(key) ?? 0
      follow = true
      const settle = () => {
        if (!follow) return
        if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y)
      }
      window.scrollTo(0, y)
      window.addEventListener('wheel', stopFollow, { passive: true })
      window.addEventListener('touchstart', stopFollow, { passive: true })
      window.addEventListener('keydown', stopFollow)
      let tries = 0
      const retry = () => {
        tries += 1
        settle()
        if (tries >= 12) follow = false
        else if (follow) timer = window.setTimeout(retry, 60)
      }
      timer = window.setTimeout(retry, 60)
    } else if (hasHash) {
      scrollToHash()
    } else if (navigationType === 'POP' || pathChanged) {
      window.scrollTo(0, 0)
    }

    window.addEventListener('scroll', remember, { passive: true })
    return () => {
      remember()
      follow = false
      window.removeEventListener('scroll', remember)
      window.removeEventListener('wheel', stopFollow)
      window.removeEventListener('touchstart', stopFollow)
      window.removeEventListener('keydown', stopFollow)
      if (timer) window.clearTimeout(timer)
    }
  }, [location.pathname, location.search, location.hash, location.key, navigationType])

  return null
}

function MenuLink({ to, children, onClick }) {
  return (
    <NavLink to={to} onClick={onClick} className={({ isActive }) => (isActive ? 'active' : undefined)}>
      {children}
    </NavLink>
  )
}

export default function SiteShell() {
  const { t, lang, setLang } = useI18n()
  const auth = useAuth()
  const [open, setOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [dropsClosed, setDropsClosed] = useState(false)
  const [unread, setUnread] = useState(0)
  const location = useLocation()

  useLayoutEffect(() => {
    const key = PAGE_TITLES[location.pathname]
    if (!key) return
    document.title = `${t(key)} · ${t('siteName')}`
  }, [location.pathname, lang, t])

  useEffect(() => {
    if (!supabase || !auth.session) {
      setUnread(0)
      return undefined
    }
    let active = true
    function load() {
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .is('read_at', null)
        .then(({ count }) => {
          if (active) setUnread(count || 0)
        })
    }
    load()
    const channel = supabase
      .channel('bell')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, load)
      .subscribe()
    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [auth.session])

  function close() {
    setOpen(false)
    setAccountOpen(false)
    setDropsClosed(true)
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }

  return (
    <div className="site">
      <ScrollMemory />
      <div className="demo-banner">
        <p>
          {t('banner')}
          {' / '}
          <a href="https://www.net.fju.edu.tw/lost/" target="_blank" rel="noreferrer">{t('bannerLink')}</a>
        </p>
      </div>
      <header className="site-header">
        <div className="brand-row">
          <Link to="/" className="brand" onClick={close}>
            <span>{t('brandKicker')}</span>
            <strong>{t('siteName')}</strong>
          </Link>
          <div className="brand-actions">
            {auth.isStaff && <Link className="staff-link" to="/admin" onClick={close}>{t('staffLink')}</Link>}
            <button className="menu-toggle" type="button" onClick={() => { setDropsClosed(false); setOpen((value) => !value) }}>
              {open ? t('closeMenu') : t('menu')}
            </button>
          </div>
        </div>
        <nav className={open ? 'menu-bar open' : 'menu-bar'}>
          <div className="wrap menu-inner">
          <MenuLink to="/" onClick={close}>{t('home')}</MenuLink>
          <div className={dropsClosed ? 'menu-drop shut' : 'menu-drop'} onMouseLeave={() => setDropsClosed(false)} onFocus={() => setDropsClosed(false)}>
            <span>{t('board')}</span>
            <div className="dropdown">
              <MenuLink to="/found" onClick={close}>{t('foundItems')}</MenuLink>
              <MenuLink to="/lost" onClick={close}>{t('lostReports')}</MenuLink>
              <MenuLink to="/police-notices" onClick={close}>{t('policeMenu')}</MenuLink>
            </div>
          </div>
          <div className={dropsClosed ? 'menu-drop shut' : 'menu-drop'} onMouseLeave={() => setDropsClosed(false)} onFocus={() => setDropsClosed(false)}>
            <span>{t('visit')}</span>
            <div className="dropdown">
              <MenuLink to="/offices" onClick={close}>{t('offices')}</MenuLink>
              <MenuLink to="/map" onClick={close}>{t('map')}</MenuLink>
            </div>
          </div>
          <MenuLink to="/how-it-works" onClick={close}>{t('how')}</MenuLink>
          <MenuLink to="/notices" onClick={close}>{t('notices')}</MenuLink>
          <MenuLink to="/about" onClick={close}>{t('about')}</MenuLink>
          <div className="menu-end">
            <button className="lang-switch" type="button" onClick={() => setLang(lang === 'en' ? 'zh' : 'en')}>
              {lang === 'en' ? '中文版' : 'English'}
            </button>
            {auth.session ? (
              <>
                <Link className="bell" to="/notifications" onClick={close} aria-label={t('notifications')}>
                  <span aria-hidden="true">🔔</span>
                  {unread > 0 && <em>{unread}</em>}
                </Link>
                <div className={`${accountOpen ? 'menu-drop account-drop open' : 'menu-drop account-drop'}${dropsClosed ? ' shut' : ''}`} onMouseLeave={() => setDropsClosed(false)} onFocus={() => setDropsClosed(false)}>
                  <button type="button" onClick={() => setAccountOpen((value) => !value)}>{auth.profile?.name || t('account')}</button>
                  <div className="dropdown">
                    <MenuLink to="/dashboard" onClick={close}>{t('dashboard')}</MenuLink>
                    <MenuLink to="/profile" onClick={close}>{t('profile')}</MenuLink>
                    <button type="button" onClick={() => { close(); auth.signOut() }}>{t('logout')}</button>
                  </div>
                </div>
              </>
            ) : (
              <MenuLink to="/login" onClick={close}>{t('login')}</MenuLink>
            )}
            <Link className="gold-btn" to="/report?kind=found" onClick={close}>{t('report')}</Link>
          </div>
          </div>
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}

function Footer() {
  const { t, lang } = useI18n()
  const [offices, setOffices] = useState([])

  useEffect(() => {
    if (!supabase) return
    supabase.from('drop_off_points').select('id, name, name_zh, phone, hours_weekly').order('sort_order').then(({ data }) => {
      setOffices(data || [])
    })
  }, [])

  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          <section>
            <p className="footer-brand">{t('siteName')}</p>
            <p>{t('footerBlurb')}</p>
            <p>{t('banner')}</p>
          </section>
          <section>
            <h3>{t('offices')}</h3>
            <NextPublicHoliday />
            <HolidayFallback />
            <div className="footer-offices">
              {offices.map((office) => (
                <div className="footer-office" key={office.id}>
                  <HoursBadge office={office} />
                  <strong>{localizedName(office, lang)}</strong>
                  <span>{office.phone}</span>
                </div>
              ))}
            </div>
          </section>
          <section>
            <h3>{t('footerQuick')}</h3>
            <p><Link to="/found">{t('foundItems')}</Link></p>
            <p><Link to="/lost">{t('lostReports')}</Link></p>
            <p><Link to="/police-notices">{t('policeMenu')}</Link></p>
            <p><Link to="/how-it-works">{t('how')}</Link></p>
            <p><Link to="/notices">{t('notices')}</Link></p>
            <p><Link to="/about">{t('about')}</Link></p>
            <p><a href="https://www.net.fju.edu.tw/lost/">{t('bannerLink')}</a></p>
            <p><Link to="/data-sources">{t('dataSources')}</Link></p>
          </section>
          <section>
            <h3>{t('forStaff')}</h3>
            <p><Link to="/admin">{t('staffLink')}</Link></p>
            <p><Link to="/login">{t('login')}</Link></p>
          </section>
        </div>
        <div className="footer-bar">
          <p>{t('photoCredit')}</p>
          <p>{t('copyright')}</p>
        </div>
      </div>
    </footer>
  )
}
