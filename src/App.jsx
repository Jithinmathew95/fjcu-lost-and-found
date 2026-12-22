import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth'
import { HolidayProvider } from './holidayContext'
import { I18nProvider } from './i18n'
import SiteShell from './components/SiteShell'
import Home from './pages/Home'
import Board from './pages/Board'
import ItemDetail from './pages/ItemDetail'
import Report from './pages/Report'
import Claim from './pages/Claim'
import Offices from './pages/Offices'
import HowItWorks from './pages/HowItWorks'
import About from './pages/About'
import Notices from './pages/Notices'
import NoticeDetail from './pages/NoticeDetail'
import Login from './pages/Login'
import Signup from './pages/Signup'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Dashboard from './pages/Dashboard'
import Profile from './pages/Profile'
import Notifications from './pages/Notifications'
import CampusMap from './pages/CampusMap'
import BackOffice from './pages/admin/BackOffice'
import Overview from './pages/admin/Overview'
import ClaimsQueue from './pages/admin/ClaimsQueue'
import Pickups from './pages/admin/Pickups'
import Intake from './pages/admin/Intake'
import ItemsTable from './pages/admin/ItemsTable'
import QrPage from './pages/admin/QrPage'
import NoticesEditor from './pages/admin/NoticesEditor'
import ListsEditor from './pages/admin/ListsEditor'
import UsersPage from './pages/admin/UsersPage'
import ActivityPage from './pages/admin/ActivityPage'
import PoliceNotices from './pages/PoliceNotices'
import DataSources from './pages/DataSources'
import NotFound from './pages/NotFound'

export default function App() {
  return (
    <I18nProvider>
      <HolidayProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<SiteShell />}>
              <Route path="/" element={<Home />} />
              <Route path="/found" element={<Board kind="found" />} />
              <Route path="/lost" element={<Board kind="lost" />} />
              <Route path="/items/:id" element={<ItemDetail />} />
              <Route path="/items/:id/claim" element={<Claim />} />
              <Route path="/report" element={<Report />} />
              <Route path="/offices" element={<Offices />} />
              <Route path="/how-it-works" element={<HowItWorks />} />
              <Route path="/about" element={<About />} />
              <Route path="/notices" element={<Notices />} />
              <Route path="/notices/:id" element={<NoticeDetail />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/claims" element={<Navigate to="/dashboard" replace />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/map" element={<CampusMap />} />
              <Route path="/police-notices" element={<PoliceNotices />} />
              <Route path="/data-sources" element={<DataSources />} />
              <Route path="/admin" element={<BackOffice />}>
                <Route index element={<Overview />} />
                <Route path="claims" element={<ClaimsQueue />} />
                <Route path="pickups" element={<Pickups />} />
                <Route path="intake" element={<Intake />} />
                <Route path="items" element={<ItemsTable />} />
                <Route path="qr" element={<QrPage />} />
                <Route path="notices" element={<NoticesEditor />} />
                <Route path="lists" element={<ListsEditor />} />
                <Route path="users" element={<UsersPage />} />
                <Route path="activity" element={<ActivityPage />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
      </HolidayProvider>
    </I18nProvider>
  )
}
