import { useEffect, useState } from 'react'
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts'
import { BarChart3 } from 'lucide-react'
import { TopBar } from '../components/layout/TopBar'
import { PageLoader } from '../components/ui/LoadingSpinner'
import { analyticsApi } from '../api/client'
import type { ScheduleProfile } from '../types'

const SCHEDULE_ORDER = ['Night', 'Morning', 'Afternoon', 'Evening', 'Weekend']
const SCHEDULE_COLORS: Record<string, string> = {
  Night:     '#3b82f6',
  Morning:   '#f59e0b',
  Afternoon: '#f97316',
  Evening:   '#8b5cf6',
  Weekend:   '#06b6d4',
}

export default function ScheduleProfilePage() {
  const [data, setData] = useState<ScheduleProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [activeSchedule, setActiveSchedule] = useState<string>('Morning')

  useEffect(() => {
    analyticsApi.scheduleProfile()
      .then((r) => setData(r.data))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <><TopBar title="Schedule Profile" /><PageLoader /></>

  const schedules = Array.from(new Set(data.map((d) => d.schedule))).sort(
    (a, b) => SCHEDULE_ORDER.indexOf(a) - SCHEDULE_ORDER.indexOf(b)
  )

  const filtered = data
    .filter((d) => d.schedule === activeSchedule)
    .sort((a, b) => a.hour - b.hour)

  const anomalousHours = filtered.filter((d) => Math.abs(d.deviation_pct) > 20)

  return (
    <div>
      <TopBar title="Schedule-Aware Energy Profiling" subtitle="Expected vs actual consumption by time period" />
      <div className="p-6 space-y-5">

        <p className="text-sm text-slate-500">
          Baselines are calculated from the previous 14 days of historical data, grouped by schedule period and hour.
          Actual values come from the most recent 24-hour period.
        </p>

        {/* Schedule tabs */}
        <div className="flex gap-2 flex-wrap">
          {schedules.map((s) => (
            <button
              key={s}
              onClick={() => setActiveSchedule(s)}
              className={`px-3 py-1.5 rounded-lg text-sm transition-colors font-medium ${
                activeSchedule === s
                  ? 'text-black font-semibold'
                  : 'bg-surface-50 text-slate-400 border border-border hover:text-slate-200'
              }`}
              style={activeSchedule === s ? { backgroundColor: SCHEDULE_COLORS[s] ?? '#84cc16' } : {}}
            >
              {s}
            </button>
          ))}
        </div>

        {filtered.length > 0 ? (
          <>
            {/* Deviation summary */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="card">
                <p className="metric-label mb-2">Avg Expected</p>
                <p className="text-xl font-bold font-mono text-slate-100">
                  {(filtered.reduce((s, d) => s + d.expected_power, 0) / filtered.length).toFixed(1)} W
                </p>
              </div>
              <div className="card">
                <p className="metric-label mb-2">Avg Actual</p>
                <p className="text-xl font-bold font-mono text-slate-100">
                  {(filtered.reduce((s, d) => s + d.actual_power, 0) / filtered.length).toFixed(1)} W
                </p>
              </div>
              <div className="card">
                <p className="metric-label mb-2">Max Deviation</p>
                <p className="text-xl font-bold font-mono text-orange-400">
                  {Math.max(...filtered.map((d) => Math.abs(d.deviation_pct))).toFixed(1)}%
                </p>
              </div>
              <div className="card">
                <p className="metric-label mb-2">Anomalous Hours</p>
                <p className={`text-xl font-bold font-mono ${anomalousHours.length > 0 ? 'text-orange-400' : 'text-lime-400'}`}>
                  {anomalousHours.length}
                </p>
              </div>
            </div>

            {/* Chart */}
            <div className="card">
              <h2 className="text-sm font-medium text-slate-200 mb-4 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-lime-400" />
                {activeSchedule} — Expected vs Actual by Hour
              </h2>
              <ResponsiveContainer width="100%" height={260}>
                <ComposedChart data={filtered} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="hour"
                    tick={{ fill: 'var(--chart-label)', fontSize: 11 }}
                    tickLine={false} axisLine={false}
                    tickFormatter={(v) => `${String(v).padStart(2,'0')}h`}
                  />
                  <YAxis tick={{ fill: 'var(--chart-label)', fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{ background: 'var(--chart-tooltip-bg)', border: '1px solid var(--chart-tooltip-border)', borderRadius: 8, fontSize: 12 }}
                    labelFormatter={(v) => `${String(v).padStart(2,'0')}:00`}
                  />
                  <Legend formatter={(v) => <span style={{ color: 'var(--chart-label)', fontSize: 11 }}>{v}</span>} />
                  <Bar dataKey="expected_power" name="Expected (W)" fill="var(--chart-muted-bar)" radius={[2,2,0,0]} maxBarSize={20} />
                  <Bar dataKey="actual_power"   name="Actual (W)"   fill="#84cc16" radius={[2,2,0,0]} maxBarSize={20} />
                  <Line type="monotone" dataKey="deviation_pct" name="Deviation %" stroke="#f97316" strokeWidth={1.5} dot={false} yAxisId={0} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* Flagged hours */}
            {anomalousHours.length > 0 && (
              <div className="card border-orange-500/20">
                <h2 className="text-sm font-semibold text-orange-400 mb-3">
                  Unusual Consumption Hours (&gt;20% deviation)
                </h2>
                <div className="space-y-2">
                  {anomalousHours.map((h) => (
                    <div key={h.hour} className="flex items-center justify-between p-3 rounded-lg bg-surface-300">
                      <div>
                        <span className="font-mono text-sm text-slate-200">{String(h.hour).padStart(2,'0')}:00</span>
                        <span className="text-xs text-slate-500 ml-2">{h.schedule}</span>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-mono">
                          <span className="text-slate-400">{h.expected_power.toFixed(1)} W</span>
                          <span className="text-slate-600 mx-1">→</span>
                          <span className="text-orange-400">{h.actual_power.toFixed(1)} W</span>
                        </p>
                        <p className="text-xs text-orange-400">{h.deviation_pct > 0 ? '+' : ''}{h.deviation_pct.toFixed(1)}%</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="card text-center py-10 text-slate-500">
            No data for the selected schedule period yet. Run the simulation to build consumption profiles.
          </div>
        )}
      </div>
    </div>
  )
}
