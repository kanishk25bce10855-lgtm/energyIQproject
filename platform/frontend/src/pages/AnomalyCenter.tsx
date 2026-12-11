import { useEffect, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { AlertTriangle, Filter, CheckCircle, ChevronDown, ChevronUp, Search } from 'lucide-react'
import { TopBar } from '../components/layout/TopBar'
import { PageLoader } from '../components/ui/LoadingSpinner'
import { SeverityBadge } from '../components/ui/SeverityBadge'
import { EmptyState } from '../components/ui/EmptyState'
import { PowerChart } from '../components/charts/PowerChart'
import { anomaliesApi } from '../api/client'
import { fmt } from '../utils/format'
import type { Anomaly } from '../types'
import toast from 'react-hot-toast'

function AnomalyDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const [detail, setDetail] = useState<any>(null)
  useEffect(() => {
    anomaliesApi.get(id).then((r) => setDetail(r.data)).catch(() => {})
  }, [id])

  if (!detail) return <div className="p-6 text-center text-slate-500">Loading…</div>

  const history = (detail.context_history ?? []).map((h: any) => ({
    timestamp: h.timestamp,
    power: h.power,
  }))

  return (
    <div className="card border-orange-500/20 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-200">Anomaly Investigation</h3>
        <button onClick={onClose} className="text-xs text-slate-500 hover:text-slate-300">Close ×</button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Device',       value: detail.device_name },
          { label: 'Severity',     value: <SeverityBadge severity={detail.severity} /> },
          { label: 'Detection',    value: <span className="text-xs text-blue-400">{detail.detection_method}</span> },
          { label: 'Votes',        value: `${detail.votes}/3 methods` },
          { label: 'Observed',     value: `${detail.observed_power?.toFixed(1)} W`, accent: 'text-orange-400' },
          { label: 'Expected',     value: `${detail.expected_power?.toFixed(1)} W` },
          { label: 'Deviation',    value: `${detail.deviation_pct?.toFixed(1)}%`, accent: 'text-orange-400' },
          { label: 'Z-Score',      value: detail.z_score?.toFixed(2) },
        ].map(({ label, value, accent }) => (
          <div key={label} className="bg-surface-300 rounded-lg p-3">
            <p className="metric-label mb-1">{label}</p>
            <p className={`text-sm font-medium font-mono ${accent || 'text-slate-200'}`}>{value}</p>
          </div>
        ))}
      </div>

      {detail.explanation && (
        <div className="bg-orange-500/5 border border-orange-500/15 rounded-lg p-4">
          <p className="text-xs font-medium text-orange-400 mb-1">Explainable AI — Why was this flagged?</p>
          <p className="text-sm text-slate-300 leading-relaxed">{detail.explanation}</p>
        </div>
      )}

      {detail.suggested_action && (
        <div className="bg-blue-500/5 border border-blue-500/15 rounded-lg p-4">
          <p className="text-xs font-medium text-blue-400 mb-1">Suggested Action</p>
          <p className="text-sm text-slate-300">{detail.suggested_action}</p>
        </div>
      )}

      {history.length > 0 && (
        <div>
          <p className="text-xs font-medium text-slate-400 mb-2">Consumption Context (±6 hours)</p>
          <PowerChart data={history} height={160} />
        </div>
      )}
    </div>
  )
}

export default function AnomalyCenter() {
  const [anomalies, setAnomalies] = useState<Anomaly[]>([])
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState<any>(null)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [filters, setFilters] = useState({ severity: '', hours: 48, unackOnly: false, search: '' })

  const load = useCallback(async () => {
    setLoading(true)
    const [aRes, sRes] = await Promise.all([
      anomaliesApi.list({
        hours: filters.hours,
        severity: filters.severity || undefined,
        unacknowledged_only: filters.unackOnly,
      }),
      anomaliesApi.stats(7),
    ])
    setAnomalies(aRes.data)
    setStats(sRes.data)
    setLoading(false)
  }, [filters])

  useEffect(() => { load() }, [load])

  async function acknowledge(id: number, e: React.MouseEvent) {
    e.stopPropagation()
    await anomaliesApi.acknowledge(id)
    toast.success('Anomaly acknowledged')
    load()
  }

  const filtered = filters.search
    ? anomalies.filter((a) =>
        a.device_name?.toLowerCase().includes(filters.search.toLowerCase()) ||
        a.severity.includes(filters.search.toLowerCase())
      )
    : anomalies

  if (loading) return <><TopBar title="Anomaly Center" /><PageLoader /></>

  return (
    <div>
      <TopBar title="Anomaly Detection Center" subtitle="Intelligent multi-method anomaly analysis" />
      <div className="p-6 space-y-5">

        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Total (7d)', value: stats.total, accent: 'text-slate-100' },
              { label: 'Unacknowledged', value: stats.unacknowledged, accent: stats.unacknowledged > 0 ? 'text-orange-400' : 'text-slate-100' },
              { label: 'Critical / High', value: (stats.by_severity?.critical ?? 0) + (stats.by_severity?.high ?? 0), accent: 'text-red-400' },
              { label: 'Detection Methods', value: Object.keys(stats.by_method ?? {}).length, accent: 'text-blue-400' },
            ].map(({ label, value, accent }) => (
              <div key={label} className="card-sm">
                <p className="metric-label mb-1">{label}</p>
                <p className={`text-2xl font-bold font-mono ${accent}`}>{value}</p>
              </div>
            ))}
          </div>
        )}

        {/* Filters */}
        <div className="card-sm flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              className="input pl-7 w-44 h-8 text-xs"
              placeholder="Search device…"
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            />
          </div>
          <select
            className="select w-32 h-8 text-xs"
            value={filters.severity}
            onChange={(e) => setFilters((f) => ({ ...f, severity: e.target.value }))}
          >
            <option value="">All severities</option>
            {['critical', 'high', 'medium', 'low'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            className="select w-28 h-8 text-xs"
            value={filters.hours}
            onChange={(e) => setFilters((f) => ({ ...f, hours: Number(e.target.value) }))}
          >
            <option value={24}>24 hours</option>
            <option value={48}>48 hours</option>
            <option value={168}>7 days</option>
            <option value={720}>30 days</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={filters.unackOnly}
              onChange={(e) => setFilters((f) => ({ ...f, unackOnly: e.target.checked }))}
              className="accent-lime-500"
            />
            Unacknowledged only
          </label>
          <span className="text-xs text-slate-600 ml-auto">{filtered.length} records</span>
        </div>

        {/* List */}
        {filtered.length === 0
          ? <EmptyState
              icon={<AlertTriangle className="w-10 h-10" />}
              title="No anomalies found"
              description="No anomalies match the current filters. The system is monitoring continuously."
            />
          : (
            <div className="space-y-2">
              {filtered.map((a) => (
                <div key={a.id}>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className={`card cursor-pointer transition-colors ${
                      a.is_acknowledged ? 'opacity-50' : ''
                    } ${expanded === a.id ? 'border-orange-500/30' : ''}`}
                    onClick={() => setExpanded(expanded === a.id ? null : a.id)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <SeverityBadge severity={a.severity} />
                        <div>
                          <p className="text-sm font-medium text-slate-200">{a.device_name}</p>
                          <p className="text-xs text-slate-500">{fmt.timestamp(a.timestamp)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right hidden md:block">
                          <p className="text-xs font-mono text-orange-400">{a.observed_power.toFixed(1)} W</p>
                          <p className="text-xs text-slate-600">exp. {a.expected_power.toFixed(1)} W</p>
                        </div>
                        <div className="text-right hidden md:block">
                          <p className="text-xs text-slate-400">{a.deviation_pct > 0 ? '+' : ''}{a.deviation_pct.toFixed(1)}%</p>
                          <p className="text-[11px] text-slate-600">{a.detection_method}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {!a.is_acknowledged && (
                            <button
                              onClick={(e) => acknowledge(a.id, e)}
                              className="p-1.5 hover:bg-lime-500/10 rounded text-slate-500 hover:text-lime-400"
                              title="Acknowledge"
                            >
                              <CheckCircle className="w-4 h-4" />
                            </button>
                          )}
                          {expanded === a.id
                            ? <ChevronUp className="w-4 h-4 text-slate-500" />
                            : <ChevronDown className="w-4 h-4 text-slate-500" />
                          }
                        </div>
                      </div>
                    </div>
                  </motion.div>

                  <AnimatePresence>
                    {expanded === a.id && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="mt-2">
                          <AnomalyDetail id={a.id} onClose={() => setExpanded(null)} />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>
          )
        }
      </div>
    </div>
  )
}
