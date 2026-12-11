import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './store/authStore'
import { AppShell } from './components/layout/AppShell'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import LiveMonitor from './pages/LiveMonitor'
import Devices from './pages/Devices'
import AnomalyCenter from './pages/AnomalyCenter'
import ScheduleProfile from './pages/ScheduleProfile'
import Analytics from './pages/Analytics'
import Forecasting from './pages/Forecasting'
import Recommendations from './pages/Recommendations'
import SimulationLab from './pages/SimulationLab'
import Hardware from './pages/Hardware'
import MLModels from './pages/MLModels'
import Settings from './pages/Settings'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((s) => s.token)
  if (!token) return <Navigate to="/login" replace />
  return <AppShell>{children}</AppShell>
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/monitor" element={<ProtectedRoute><LiveMonitor /></ProtectedRoute>} />
      <Route path="/devices" element={<ProtectedRoute><Devices /></ProtectedRoute>} />
      <Route path="/anomalies" element={<ProtectedRoute><AnomalyCenter /></ProtectedRoute>} />
      <Route path="/schedule" element={<ProtectedRoute><ScheduleProfile /></ProtectedRoute>} />
      <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
      <Route path="/forecast" element={<ProtectedRoute><Forecasting /></ProtectedRoute>} />
      <Route path="/recommendations" element={<ProtectedRoute><Recommendations /></ProtectedRoute>} />
      <Route path="/simulation" element={<ProtectedRoute><SimulationLab /></ProtectedRoute>} />
      <Route path="/hardware" element={<ProtectedRoute><Hardware /></ProtectedRoute>} />
      <Route path="/ml" element={<ProtectedRoute><MLModels /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
