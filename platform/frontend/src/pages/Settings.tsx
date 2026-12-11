import { useState } from 'react'
import { motion } from 'framer-motion'
import { Settings as SettingsIcon, Save } from 'lucide-react'
import toast from 'react-hot-toast'
import { TopBar } from '../components/layout/TopBar'
import { useAuthStore } from '../store/authStore'
import { authApi } from '../api/client'

export default function Settings() {
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)
  const [form, setForm] = useState({
    full_name: user?.full_name ?? '',
    tariff_rate: user?.tariff_rate ?? 11.5,
    tariff_currency: user?.tariff_currency ?? 'PHP',
  })
  const [saving, setSaving] = useState(false)

  const f = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((v) => ({ ...v, [k]: e.target.type === 'number' ? Number(e.target.value) : e.target.value }))

  async function save() {
    setSaving(true)
    try {
      const res = await authApi.updateMe(form)
      setUser(res.data)
      toast.success('Settings saved')
    } catch {
      toast.error('Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <TopBar title="Settings" subtitle="Account and system configuration" />
      <div className="p-6 max-w-xl space-y-6">

        {/* Profile */}
        <div className="card space-y-4">
          <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
            <SettingsIcon className="w-4 h-4 text-lime-400" />
            Profile
          </h2>
          <div>
            <label className="metric-label block mb-1.5">Full Name</label>
            <input className="input" value={form.full_name} onChange={f('full_name')} />
          </div>
          <div>
            <label className="metric-label block mb-1">Email</label>
            <input className="input" value={user?.email ?? ''} disabled />
          </div>
          <div>
            <label className="metric-label block mb-1">Username</label>
            <input className="input" value={user?.username ?? ''} disabled />
          </div>
        </div>

        {/* Tariff */}
        <div className="card space-y-4">
          <h2 className="text-sm font-semibold text-slate-200">Electricity Tariff</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="metric-label block mb-1.5">Rate (per kWh)</label>
              <input className="input" type="number" step={0.1} min={0} value={form.tariff_rate} onChange={f('tariff_rate')} />
            </div>
            <div>
              <label className="metric-label block mb-1.5">Currency</label>
              <select className="select" value={form.tariff_currency} onChange={f('tariff_currency')}>
                {['PHP', 'USD', 'EUR', 'GBP', 'SGD', 'INR'].map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <p className="text-xs text-slate-600">
            The tariff rate is used for all cost calculations throughout the platform.
            Default: PHP 11.50/kWh (approximate Philippine average rate).
          </p>
        </div>

        {/* Anomaly thresholds info */}
        <div className="card space-y-3">
          <h2 className="text-sm font-semibold text-slate-200">Anomaly Detection Thresholds</h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            {[
              { label: 'Z-Score Threshold',     value: '3.0 σ' },
              { label: 'Spike Multiplier',       value: '1.5×' },
              { label: 'IF Contamination',       value: '5%' },
              { label: 'Hybrid Vote Threshold',  value: '2 / 3 methods' },
            ].map(({ label, value }) => (
              <div key={label} className="bg-surface-300 rounded-lg p-3">
                <p className="metric-label">{label}</p>
                <p className="text-sm font-mono text-slate-200 mt-0.5">{value}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-600">
            Thresholds are configured in backend/app/core/config.py and require a backend restart to change.
          </p>
        </div>

        <button onClick={save} disabled={saving} className="btn-primary">
          <Save className="w-4 h-4" />
          {saving ? 'Saving…' : 'Save Settings'}
        </button>
      </div>
    </div>
  )
}
