import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard, Activity, Cpu, AlertTriangle, BarChart3,
  TrendingUp, Lightbulb, FlaskConical, Wifi, Settings,
  Zap, LogOut, BrainCircuit,
} from 'lucide-react'
import clsx from 'clsx'
import { useAuthStore } from '../../store/authStore'

const navItems = [
  { to: '/',           label: 'Overview',        icon: LayoutDashboard },
  { to: '/monitor',    label: 'Live Monitor',     icon: Activity },
  { to: '/devices',    label: 'Devices',          icon: Cpu },
  { to: '/anomalies',  label: 'Anomaly Center',   icon: AlertTriangle },
  { to: '/schedule',   label: 'Schedule Profile', icon: BarChart3 },
  { to: '/analytics',  label: 'Analytics',        icon: TrendingUp },
  { to: '/forecast',   label: 'Forecasting',      icon: TrendingUp },
  { to: '/recommendations', label: 'Recommendations', icon: Lightbulb },
  { to: '/simulation', label: 'Simulation Lab',   icon: FlaskConical },
  { to: '/hardware',   label: 'Hardware',         icon: Wifi },
  { to: '/ml',         label: 'ML Models',        icon: BrainCircuit },
  { to: '/settings',   label: 'Settings',         icon: Settings },
]

export function Sidebar() {
  const logout = useAuthStore((s) => s.logout)
  const user = useAuthStore((s) => s.user)

  return (
    <aside className="fixed left-0 top-0 h-screen w-56 bg-surface-100 border-r border-border flex flex-col z-40">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-5 py-5 border-b border-border">
        <div className="w-7 h-7 bg-lime-500 rounded-lg flex items-center justify-center">
          <Zap className="w-4 h-4 text-black" />
        </div>
        <div>
          <span className="text-sm font-bold text-slate-100">EnergyIQ</span>
          <span className="block text-[10px] text-slate-500 leading-none">IoT Energy Platform</span>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-3 px-2">
        <div className="space-y-0.5">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) => clsx(
                'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors',
                isActive
                  ? 'bg-lime-500/10 text-lime-400 font-medium'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-surface-50',
              )}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* User */}
      <div className="border-t border-border p-3">
        <div className="flex items-center gap-2.5 px-2 py-1.5 mb-1">
          <div className="w-7 h-7 rounded-full bg-lime-500/20 flex items-center justify-center text-xs font-bold text-lime-400">
            {user?.full_name?.[0] ?? user?.username?.[0] ?? 'U'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-slate-200 truncate">{user?.full_name || user?.username}</p>
            <p className="text-[10px] text-slate-500 truncate">{user?.email}</p>
          </div>
        </div>
        <button
          onClick={logout}
          className="flex items-center gap-2 w-full px-3 py-2 rounded-lg text-xs text-slate-500 hover:text-red-400 hover:bg-red-500/5 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </aside>
  )
}
