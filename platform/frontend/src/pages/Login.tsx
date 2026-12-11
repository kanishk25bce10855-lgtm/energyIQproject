import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Zap, Eye, EyeOff } from 'lucide-react'
import axios from 'axios'
import toast from 'react-hot-toast'
import { authApi } from '../api/client'
import { useAuthStore } from '../store/authStore'
import { ThemeToggle } from '../components/ui/ThemeToggle'

function getAuthErrorMessage(error: unknown, fallback: string): string {
  if (!axios.isAxiosError(error)) return fallback
  if (!error.response) return 'Unable to reach the server. Check your connection.'
  if (error.response.status >= 500) {
    return `Server error (${error.response.status}). Please try again later.`
  }

  const detail = (error.response.data as { detail?: unknown } | undefined)?.detail
  return typeof detail === 'string' ? detail : fallback
}

export default function Login() {
  const navigate = useNavigate()
  const setAuth = useAuthStore((s) => s.setAuth)
  const [tab, setTab] = useState<'login' | 'register'>('login')
  const [loading, setLoading] = useState(false)
  const [showPw, setShowPw] = useState(false)
  const [form, setForm] = useState({ email: '', username: 'demo', password: 'demo1234', full_name: '' })

  const field = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  function switchTab(nextTab: 'login' | 'register') {
    if (nextTab === tab) return
    setTab(nextTab)
    setForm((current) => ({
      ...current,
      email: '',
      username: nextTab === 'login' ? 'demo' : '',
      password: nextTab === 'login' ? 'demo1234' : '',
      full_name: '',
    }))
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await authApi.login(form.username, form.password)
      setAuth(res.data.access_token, res.data.user)
      navigate('/')
    } catch (error) {
      toast.error(getAuthErrorMessage(error, 'Invalid credentials'))
    } finally {
      setLoading(false)
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await authApi.register(form)
      setAuth(res.data.access_token, res.data.user)
      navigate('/')
    } catch (error) {
      toast.error(getAuthErrorMessage(error, 'Registration failed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-surface-200 flex items-center justify-center p-4">
      <div className="fixed right-4 top-4">
        <ThemeToggle />
      </div>
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm"
      >
        {/* Logo */}
        <div className="flex items-center gap-3 mb-8 justify-center">
          <div className="w-10 h-10 bg-lime-500 rounded-xl flex items-center justify-center">
            <Zap className="w-6 h-6 text-black" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-100">EnergyIQ</h1>
            <p className="text-xs text-slate-500">IoT Energy Intelligence Platform</p>
          </div>
        </div>

        <div className="card">
          {/* Tabs */}
          <div className="flex border-b border-border mb-5 -mx-5 px-5">
            {(['login', 'register'] as const).map((t) => (
              <button
                key={t}
                onClick={() => switchTab(t)}
                className={`pb-3 mr-4 text-sm font-medium border-b-2 transition-colors ${
                  tab === t
                    ? 'border-lime-500 text-lime-400'
                    : 'border-transparent text-slate-500 hover:text-slate-300'
                }`}
              >
                {t === 'login' ? 'Sign In' : 'Register'}
              </button>
            ))}
          </div>

          <form onSubmit={tab === 'login' ? handleLogin : handleRegister} className="space-y-4">
            {tab === 'register' && (
              <>
                <div>
                  <label className="metric-label block mb-1.5">Full Name</label>
                  <input className="input" value={form.full_name} onChange={field('full_name')} placeholder="Your name" />
                </div>
                <div>
                  <label className="metric-label block mb-1.5">Email</label>
                  <input className="input" type="email" value={form.email} onChange={field('email')} placeholder="you@example.com" required />
                </div>
              </>
            )}

            <div>
              <label className="metric-label block mb-1.5">Username</label>
              <input className="input" value={form.username} onChange={field('username')} placeholder="username" required />
            </div>

            <div>
              <label className="metric-label block mb-1.5">Password</label>
              <div className="relative">
                <input
                  className="input pr-10"
                  type={showPw ? 'text' : 'password'}
                  value={form.password}
                  onChange={field('password')}
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-2.5 mt-1">
              {loading ? 'Please wait…' : tab === 'login' ? 'Sign In' : 'Create Account'}
            </button>

            {tab === 'login' && (
              <p className="text-xs text-center text-slate-500 mt-2">
                Demo credentials: <span className="text-lime-400 font-mono">demo / demo1234</span>
              </p>
            )}
          </form>
        </div>

        <p className="text-center text-xs text-slate-600 mt-6">
          IoT-Based Energy Audit & Anomaly Detection System
        </p>
      </motion.div>
    </div>
  )
}
