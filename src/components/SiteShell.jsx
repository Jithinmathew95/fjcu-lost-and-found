import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'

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
    supabase.from('drop_off_points').select('id, name, name_zh, hours, phone').order('sort_order').then(({ data }) => {
      setOffices(data || [])
    })
  }, [])

  return (
    <footer className="site-footer">
      <div className="wrap">
      <div className="footer-grid">
        {offices.map((office) => (
          <section key={office.id}>
            <h3>{lang === 'zh' ? office.name_zh : office.name}</h3>
            <p>{office.hours}</p>
            <p>{office.phone}</p>
          </section>
        ))}
        <section>
          <h3>{t('footerQuick')}</h3>
          <p><Link to="/found">{t('foundItems')}</Link></p>
          <p><Link to="/lost">{t('lostReports')}</Link></p>
          <p><Link to="/how-it-works">{t('how')}</Link></p>
          <p><Link to="/about">{t('about')}</Link></p>
          <p><a href="https://www.net.fju.edu.tw/lost/">{t('bannerLink')}</a></p>
        </section>
      </div>
      <p className="credit">{t('photoCredit')}</p>
    </div>
    </footer>
  )
}
