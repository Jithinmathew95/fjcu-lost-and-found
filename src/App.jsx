import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth'
import PageLinks from './components/PageLinks'
import Home from './pages/Home'
import Report from './pages/Report'
import ItemDetail from './pages/ItemDetail'
import Claim from './pages/Claim'
import MyClaims from './pages/MyClaims'
import Admin from './pages/Admin'
import Login from './pages/Login'
import Signup from './pages/Signup'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="page">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/report" element={<Report />} />
            <Route path="/items/:id" element={<ItemDetail />} />
            <Route path="/items/:id/claim" element={<Claim />} />
            <Route path="/claims" element={<MyClaims />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
          </Routes>
          <PageLinks />
        </div>
      </BrowserRouter>
    </AuthProvider>
  )
}
