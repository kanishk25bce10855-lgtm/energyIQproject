import { useEffect, useState } from 'react'
import { ResponsiveContainer, ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'
import { TrendingUp, Info } from 'lucide-react'
import { TopBar } from '../components/layout/TopBar'
import { PageLoader } from '../components/ui/LoadingSpinner'
import { analyticsApi } from '../api/client'
import { useAuthStore } from '../store/authStore'
import type { ForecastPoint, DailyForecast } from '../types'

export default function Forecasting() {
  const user = useAuthStore((s) => s.user)
  const [loading, setLoading] = useState(true)
  const [forecast24h, setForecast24h] = useState<ForecastPoint[]>([])
  const [forecast7d, setForecast7d] = useState<DailyForecast[]>([])
  const currency = user?.tariff_currency ?? 'PHP'

  useEffect(() => {
    Promise.all([analyticsApi.forecast24h(), analyticsApi.forecast7d()])
      .then(([h, d]) => { setForecast24h(h.data); setForecast7d(d.data) })
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <><TopBar title="Forecasting" /><PageLoader /></>

  const nextDayCost = forecast24h.reduce((s, p) => s + p.forecasted_cost, 0)
  const nextWeekCost = forecast7d.reduce((s, p) => s + p.forecasted_cost, 0)

  const CustomTooltip24 = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null
    return (
      <div className="bg-surface-50 border border-border rounded-lg px-3 py-2 text-xs shadow-xl">
        <p className="text-slate-400">{String(payload[0]?.payload?.hour).padStart(2,'0')}:00</p>
        <p className="text-lime-400 font-mono">{payload[0]?.value?.toFixed(1)} W (forecast)</p>
        <p className="text-slate-500 text-[11px]">
          {payload[1]?.value?.toFixed(1)}–{payload[2]?.value?.toFixed(1)} W (90% CI)
        </p>
      </div>
    )
  }

  return (
    <div>
      <TopBar title="Consumption Forecasting" subtitle="Data-driven energy predictions" />
      <div className="p-6 space-y-6">

        {/* Disclaimer */}
        <div className="flex items-start gap-3 p-4 bg-blue-500/5 border border-blue-500/15 rounded-xl">
          <Info className="w-4 h-4 text-blue-400 mt-0.5 shrink-0" />
          <p className="text-xs text-slate-400">
            Forecasts are generated using a seasonal decomposition model with linear trend extrapolation from the last 14 days of historical data.
            Predictions show a 90% prediction interval. Forecasts are estimates — not measurements.
          </p>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="card">
            <p className="metric-label mb-2">Next 24h (kWh)</p>
            <p className="text-2xl font-bold font-mono text-slate-100">
              {forecast24h.reduce((s, p) => s + p.forecasted_kwh, 0).toFixed(3)}
            </p>
          </div>
          <div className="card">
            <p className="metric-label mb-2">Next 24h Cost</p>
            <p className="text-2xl font-bold font-mono text-lime-400">
              {currency} {nextDayCost.toFixed(2)}
            </p>
          </div>
          <div className="card">
            <p className="metric-label mb-2">Next 7-Day (kWh)</p>
            <p className="text-2xl font-bold font-mono text-slate-100">
              {forecast7d.reduce((s, p) => s + p.forecasted_kwh, 0).toFixed(2)}
            </p>
          </div>
          <div className="card">
            <p className="metric-label mb-2">Next 7-Day Cost</p>
            <p className="text-2xl font-bold font-mono text-lime-400">
              {currency} {nextWeekCost.toFixed(2)}
            </p>
          </div>
        </div>

        {/* 24h forecast chart */}
        {forecast24h.length > 0 && (
          <div className="card">
            <h2 className="text-sm font-medium text-slate-200 mb-4 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-lime-400" />
              Next 24-Hour Power Forecast
            </h2>
            <ResponsiveContainer width="100%" height={260}>
              <ComposedChart data={forecast24h} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="ciGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#3b82f6" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis
                  dataKey="hour"
                  tick={{ fill: 'var(--chart-label)', fontSize: 11 }}
                  tickLine={false} axisLine={false}
                  tickFormatter={(v) => `${String(v).padStart(2,'0')}h`}
                />
                <YAxis tick={{ fill: 'var(--chart-label)', fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip content={<CustomTooltip24 />} />
                <Area dataKey="upper_bound" fill="url(#ciGrad)" stroke="none" />
                <Area dataKey="lower_bound" fill="rgb(var(--color-surface-200))" stroke="none" />
                <Line type="monotone" dataKey="forecasted_power" stroke="#84cc16" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* 7-day forecast table */}
        {forecast7d.length > 0 && (
          <div className="card overflow-x-auto">
            <h2 className="text-sm font-medium text-slate-200 mb-4">7-Day Forecast</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b border-border">
                  <th className="pb-2 pr-4 metric-label">Date</th>
                  <th className="pb-2 pr-4 metric-label">Day</th>
                  <th className="pb-2 pr-4 metric-label">Forecast (kWh)</th>
                  <th className="pb-2 pr-4 metric-label">Range</th>
                  <th className="pb-2 metric-label">Est. Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {forecast7d.map((d) => (
                  <tr key={d.date} className="text-slate-300">
                    <td className="py-2.5 pr-4 font-mono text-slate-400">{d.date}</td>
                    <td className="py-2.5 pr-4 text-slate-200 font-medium">{d.day_name}</td>
                    <td className="py-2.5 pr-4 font-mono text-slate-100">{d.forecasted_kwh.toFixed(3)}</td>
                    <td className="py-2.5 pr-4 font-mono text-slate-500 text-xs">
                      {d.lower_bound.toFixed(3)} – {d.upper_bound.toFixed(3)}
                    </td>
                    <td className="py-2.5 font-mono text-lime-400">{currency} {d.forecasted_cost.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {(forecast24h.length === 0 && forecast7d.length === 0) && (
          <div className="card text-center py-12 text-slate-500">
            Not enough historical data yet. Run the simulation for a while to build a forecast baseline.
          </div>
        )}
      </div>
    </div>
  )
}
