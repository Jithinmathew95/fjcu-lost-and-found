import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import { SkeletonLines } from '../../components/Skeleton'
import { useAuth } from '../../auth'
import { useI18n } from '../../i18n'

const LINKS = [
  ['/admin', 'overview', true, false],
  ['/admin/claims', 'claimsQueue', false, false],
  ['/admin/pickups', 'todayPickups', false, false],
  ['/admin/intake', 'intake', false, false],
  ['/admin/items', 'items', false, false],
  ['/admin/qr', 'qr', false, false],
  ['/admin/notices', 'notices', false, true],
  ['/admin/lists', 'lists', false, true],
  ['/admin/users', 'users', false, true],
  ['/admin/activity', 'activity', false, false],
]

export default function BackOffice() {
  const auth = useAuth()
  const { t } = useI18n()
  const location = useLocation()

  if (auth.loading || (auth.session && !auth.profile)) return <div className="wrap section"><SkeletonLines count={5} /></div>
  if (!auth.session) return <Navigate to="/login" replace state={{ next: location.pathname }} />
  if (!auth.isStaff) return <div className="wrap section"><p className="empty">{t('onlyDesk')}</p></div>

  const adminOnly = ['/admin/notices', '/admin/lists', '/admin/users'].includes(location.pathname)

  return (
    <div className="back-office">
      <aside className="side-nav">
        <strong style={{ padding: '0 16px' }}>{t('backOffice')}</strong>
        {LINKS.filter((link) => !link[3] || auth.isAdmin).map(([to, key, end]) => (
          <NavLink key={to} to={to} end={end}>{t(key)}</NavLink>
        ))}
      </aside>
      <section className="office-main">
        {adminOnly && !auth.isAdmin ? <p className="empty">{t('onlyAdmins')}</p> : <Outlet />}
      </section>
    </div>
  )
}
