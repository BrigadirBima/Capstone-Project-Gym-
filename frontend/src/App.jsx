import { useEffect } from 'react'
import { Routes, Route, Navigate, useLocation, Link } from 'react-router-dom'
import Navbar from './components/Navbar.jsx'
import Footer from './components/Footer.jsx'
import Toaster from './components/Toaster.jsx'
import Home from './pages/Home.jsx'
import Login from './pages/Login.jsx'
import Register from './pages/Register.jsx'
import AdminLogin from './admin/AdminLogin.jsx'
import AdminLayout, { RequireAdmin } from './admin/AdminLayout.jsx'
import { DashboardPage, MembersPage, PlansPage, TrainersPage, BookingsPage, PaymentsPage, RemindersPage, ReportsPage, StreamlitAnalyticsPage } from './admin/AdminPages.jsx'
import { useApp } from './context/AppContext.jsx'

// Scroll ke section saat ada #hash, atau kembali ke atas saat pindah halaman
function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const el = document.querySelector(hash)
      if (el) {
        requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }))
        return
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [pathname, hash])
  return null
}

function RequireAuth({ children }) {
  const { user } = useApp()
  const location = useLocation()
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return children
}

function NotFound() {
  return (
    <main className="grid min-h-[70vh] place-items-center bg-blush px-5 text-center">
      <div className="animate-fade-up">
        <p className="eyebrow">Error 404</p>
        <h1 className="mt-3 text-4xl font-black text-maroon-900 md:text-5xl">Halaman tidak ditemukan</h1>
        <p className="mt-3 text-sm text-maroon-900/55">Sepertinya kamu tersesat. Yuk kembali ke beranda.</p>
        <Link to="/" className="btn-pink mt-8">Kembali ke beranda</Link>
      </div>
    </main>
  )
}

export default function App() {
  const { pathname } = useLocation()
  const isAdmin = pathname.startsWith('/admin')

  // Area admin punya layout sendiri (sidebar), tanpa navbar & footer publik
  if (isAdmin) {
    return (
      <>
        <ScrollManager />
        <Routes>
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <AdminLayout />
              </RequireAdmin>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="members" element={<MembersPage />} />
            <Route path="plans" element={<PlansPage />} />
            <Route path="trainers" element={<TrainersPage />} />
            <Route path="bookings" element={<BookingsPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="reminders" element={<RemindersPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="analytics" element={<StreamlitAnalyticsPage />} />
          </Route>
        </Routes>
        <Toaster />
      </>
    )
  }

  const showFooter = pathname === '/'

  return (
    <div className="flex min-h-screen flex-col">
      <ScrollManager />
      <Navbar />
      <div className="flex-1">
        <div key={pathname} className="animate-fade-in">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/member" element={<RequireAuth><Navigate to="/#member" replace /></RequireAuth>} />
            {/* rute lama diarahkan ke section di beranda */}
            <Route path="/member/paket" element={<Navigate to="/#membership" replace />} />
            <Route path="/jadwal" element={<Navigate to="/#jadwal" replace />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
      </div>
      {showFooter && <Footer />}
      <Toaster />
    </div>
  )
}
