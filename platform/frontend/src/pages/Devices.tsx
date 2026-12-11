import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Plus, Pencil, Trash2, Cpu, ChevronRight } from 'lucide-react'
import toast from 'react-hot-toast'
import { TopBar } from '../components/layout/TopBar'
import { PageLoader } from '../components/ui/LoadingSpinner'
import { EmptyState } from '../components/ui/EmptyState'
import { PowerChart } from '../components/charts/PowerChart'
import { devicesApi } from '../api/client'
import { fmt } from '../utils/format'
import type { Device } from '../types'

const CATEGORIES = ['HVAC', 'Appliance', 'Lighting', 'Electronics', 'Other']
const PRIORITIES = ['low', 'medium', 'high']

function DeviceForm({ initial, onSave, onCancel }: {
  initial?: Partial<Device>
  onSave: (data: Partial<Device>) => void
  onCancel: () => void
}) {
  const [form, setForm] = useState({
    name: initial?.name ?? '',
    category: initial?.category ?? 'Appliance',
    rated_power: initial?.rated_power ?? 100,
    rated_voltage: initial?.rated_voltage ?? 220,
    location: initial?.location ?? 'General',
    schedule_start: initial?.schedule_start ?? '06:00',
    schedule_end: initial?.schedule_end ?? '22:00',
    priority: initial?.priority ?? 'medium',
    is_simulated: initial?.is_simulated ?? true,
  })
  const f = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((v) => ({ ...v, [k]: e.target.type === 'number' ? Number(e.target.value) : e.target.value }))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="metric-label block mb-1">Name</label>
          <input className="input" value={form.name} onChange={f('name')} placeholder="Air Conditioner" />
        </div>
        <div>
          <label className="metric-label block mb-1">Category</label>
          <select className="select" value={form.category} onChange={f('category')}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="metric-label block mb-1">Rated Power (W)</label>
          <input className="input" type="number" value={form.rated_power} onChange={f('rated_power')} min={1} />
        </div>
        <div>
          <label className="metric-label block mb-1">Rated Voltage (V)</label>
          <input className="input" type="number" value={form.rated_voltage} onChange={f('rated_voltage')} />
        </div>
        <div>
          <label className="metric-label block mb-1">Location</label>
          <input className="input" value={form.location} onChange={f('location')} placeholder="Living Room" />
        </div>
        <div>
          <label className="metric-label block mb-1">Priority</label>
          <select className="select" value={form.priority} onChange={f('priority')}>
            {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label className="metric-label block mb-1">Schedule Start</label>
          <input className="input" type="time" value={form.schedule_start} onChange={f('schedule_start')} />
        </div>
        <div>
          <label className="metric-label block mb-1">Schedule End</label>
          <input className="input" type="time" value={form.schedule_end} onChange={f('schedule_end')} />
        </div>
      </div>
      <div className="flex gap-2 justify-end pt-2">
        <button className="btn-secondary" onClick={onCancel}>Cancel</button>
        <button className="btn-primary" onClick={() => onSave(form)}>Save Device</button>
      </div>
    </div>
  )
}

export default function Devices() {
  const [devices, setDevices] = useState<Device[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Device | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [selectedStats, setSelectedStats] = useState<any>(null)

  const load = async () => {
    const res = await devicesApi.list()
    setDevices(res.data)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function handleSelect(d: Device) {
    setSelected(d.id)
    const res = await devicesApi.stats(d.id, 168)
    setSelectedStats(res.data)
  }

  async function handleCreate(data: Partial<Device>) {
    await devicesApi.create(data)
    toast.success('Device added')
    setShowForm(false)
    load()
  }

  async function handleUpdate(data: Partial<Device>) {
    if (!editing) return
    await devicesApi.update(editing.id, data)
    toast.success('Device updated')
    setEditing(null)
    load()
  }

  async function handleDelete(id: number) {
    if (!confirm('Delete this device?')) return
    await devicesApi.delete(id)
    toast.success('Device deleted')
    if (selected === id) { setSelected(null); setSelectedStats(null) }
    load()
  }

  async function handleToggle(d: Device) {
    await devicesApi.update(d.id, { is_active: !d.is_active })
    load()
  }

  if (loading) return <><TopBar title="Devices" /><PageLoader /></>

  return (
    <div>
      <TopBar title="Device Management" subtitle={`${devices.length} devices configured`} />
      <div className="p-6 space-y-5">

        {/* Header */}
        <div className="flex items-center justify-between">
          <p className="text-sm text-slate-500">Manage and monitor individual electrical loads</p>
          <button className="btn-primary" onClick={() => setShowForm(true)}>
            <Plus className="w-4 h-4" /> Add Device
          </button>
        </div>

        {/* Add form */}
        {showForm && (
          <div className="card">
            <h3 className="text-sm font-medium text-slate-200 mb-4">New Device</h3>
            <DeviceForm onSave={handleCreate} onCancel={() => setShowForm(false)} />
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Device list */}
          <div className="space-y-3">
            {devices.length === 0
              ? <EmptyState icon={<Cpu className="w-10 h-10" />} title="No devices yet" description="Add your first electrical device to begin monitoring." />
              : devices.map((d) => (
                <motion.div
                  key={d.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`card cursor-pointer transition-colors ${selected === d.id ? 'border-lime-500/40' : ''}`}
                  onClick={() => handleSelect(d)}
                >
                  {editing?.id === d.id ? (
                    <DeviceForm initial={editing} onSave={handleUpdate} onCancel={() => setEditing(null)} />
                  ) : (
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`w-2.5 h-2.5 rounded-full ${d.is_active ? 'bg-lime-400' : 'bg-slate-600'}`} />
                        <div>
                          <p className="text-sm font-medium text-slate-200">{d.name}</p>
                          <p className="text-xs text-slate-500">{d.category} · {d.location} · {d.rated_power} W</p>
                          <p className="text-xs text-slate-600 mt-0.5">{d.schedule_start} – {d.schedule_end}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs px-2 py-0.5 rounded-full border ${
                          d.priority === 'high' ? 'badge-orange' : d.priority === 'low' ? 'badge-gray' : 'badge-blue'
                        }`}>{d.priority}</span>
                        <button className="p-1.5 hover:bg-surface-300 rounded text-slate-500 hover:text-slate-200" onClick={(e) => { e.stopPropagation(); setEditing(d) }}>
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button className="p-1.5 hover:bg-red-500/10 rounded text-slate-500 hover:text-red-400" onClick={(e) => { e.stopPropagation(); handleDelete(d.id) }}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <ChevronRight className="w-4 h-4 text-slate-600" />
                      </div>
                    </div>
                  )}
                </motion.div>
              ))}
          </div>

          {/* Device stats */}
          {selectedStats && (
            <div className="space-y-4">
              <div className="card">
                <h3 className="text-sm font-medium text-slate-200 mb-4">{selectedStats.device?.name} — Stats</h3>
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div>
                    <p className="metric-label">Total kWh (7d)</p>
                    <p className="text-lg font-mono font-semibold text-slate-100">{selectedStats.total_kwh?.toFixed(3)} kWh</p>
                  </div>
                  <div>
                    <p className="metric-label">Average Power</p>
                    <p className="text-lg font-mono font-semibold text-slate-100">{fmt.power(selectedStats.avg_power ?? 0)}</p>
                  </div>
                  <div>
                    <p className="metric-label">Peak Power</p>
                    <p className="text-lg font-mono font-semibold text-orange-400">{fmt.power(selectedStats.peak_power ?? 0)}</p>
                  </div>
                  <div>
                    <p className="metric-label">Anomalies (7d)</p>
                    <p className={`text-lg font-mono font-semibold ${selectedStats.anomaly_count > 0 ? 'text-orange-400' : 'text-lime-400'}`}>
                      {selectedStats.anomaly_count}
                    </p>
                  </div>
                </div>
                {selectedStats.readings?.length > 0 && (
                  <PowerChart data={selectedStats.readings} height={160} />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
