import { useEffect, useState } from 'react'
import { TopBar } from '../components/layout/TopBar'
import { PageLoader } from '../components/ui/LoadingSpinner'
import { DailyBarChart } from '../components/charts/DailyBarChart'
import { DevicePieChart } from '../components/charts/DevicePieChart'
import { HourlyHeatmap } from '../components/charts/HourlyHeatmap'
import { analyticsApi } from '../api/client'
import { useAuthStore } from '../store/authStore'
import type { DailyPoint, DeviceConsumption, HourlyPoint } from '../types'

export default function Analytics() {
  const user = useAuthStore((s) => s.user)
  const [loading, setLoading] = useState(true)
  const [daily, setDaily] = useState<DailyPoint[]>([])
  const [devices, setDevices] = useState<DeviceConsumption[]>([])
  const [hourly, setHourly] = useState<HourlyPoint[]>([])
  const [days, setDays] = useState(30)
  const currency = user?.tariff_currency ?? 'PHP'
  const tariff = user?.tariff_rate ?? 11.5

  useEffect(() => {
    setLoading(true)
    Promise.all([
      analyticsApi.daily(days),
      analyticsApi.devices(days),
      analyticsApi.hourly(days),
    ]).then(([d, dev, h]) => {
      setDaily(d.data)
      setDevices(dev.data)
      setHourly(h.data)
      setLoading(false)
    })
  }, [days])

  if (loading) return <><TopBar title="Analytics" /><PageLoader /></>

  const totalKwh = daily.reduce((s, d) => s + d.total_kwh, 0)
  const totalCost = totalKwh * tariff
  const peakPower = Math.max(...daily.map((d) => d.peak_power), 0)
  const avgPower = daily.length > 0 ? daily.reduce((s, d) => s + d.avg_power, 0) / daily.length : 0

  return (
    <div>
      <TopBar title="Energy Analytics" subtitle="Consumption reports and auditing" />
      <div className="p-6 space-y-6">

        {/* Period selector */}
        <div className="flex items-center gap-3">
          {[7, 14, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                days === d ? 'bg-lime-500 text-black font-medium' : 'bg-surface-50 text-slate-400 border border-border hover:text-slate-200'
              }`}
            >
              {d}d
            </button>
          ))}
          <span className="text-xs text-slate-500 ml-2">Report period</span>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Total Consumption', value: `${totalKwh.toFixed(2)} kWh` },
            { label: 'Total Cost', value: `${currency} ${totalCost.toFixed(2)}` },
            { label: 'Peak Power', value: `${peakPower.toFixed(1)} W` },
            { label: 'Average Power', value: `${avgPower.toFixed(1)} W` },
          ].map(({ label, value }) => (
            <div key={label} className="card">
              <p className="metric-label mb-2">{label}</p>
              <p className="text-xl font-semibold font-mono text-slate-100">{value}</p>
            </div>
          ))}
        </div>

        {/* Daily kWh */}
        <div className="card">
          <h2 className="text-sm font-medium text-slate-200 mb-4">Daily Energy Consumption (kWh)</h2>
          <DailyBarChart data={daily} height={200} valueKey="total_kwh" />
        </div>

        {/* Device breakdown + hourly */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card">
            <h2 className="text-sm font-medium text-slate-200 mb-4">Device Consumption Share</h2>
            <DevicePieChart data={devices} height={240} />
          </div>
          <div className="card">
            <h2 className="text-sm font-medium text-slate-200 mb-4">Hourly Average Profile</h2>
            <HourlyHeatmap data={hourly} height={240} />
          </div>
        </div>

        {/* Device table */}
        <div className="card overflow-x-auto">
          <h2 className="text-sm font-medium text-slate-200 mb-4">Device-wise Consumption Report</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b border-border">
                <th className="pb-2 pr-4 metric-label">Device</th>
                <th className="pb-2 pr-4 metric-label">Category</th>
                <th className="pb-2 pr-4 metric-label">Total kWh</th>
                <th className="pb-2 pr-4 metric-label">Avg Power</th>
                <th className="pb-2 pr-4 metric-label">Est. Cost</th>
                <th className="pb-2 metric-label">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {devices.map((d) => {
                const share = totalKwh > 0 ? (d.total_kwh / totalKwh) * 100 : 0
                return (
                  <tr key={d.device_id} className="text-slate-300">
                    <td className="py-2.5 pr-4 font-medium text-slate-200">{d.device_name}</td>
                    <td className="py-2.5 pr-4 text-slate-500">{d.category}</td>
                    <td className="py-2.5 pr-4 font-mono">{d.total_kwh.toFixed(3)}</td>
                    <td className="py-2.5 pr-4 font-mono">{d.avg_power.toFixed(1)} W</td>
                    <td className="py-2.5 pr-4 font-mono text-lime-400">{currency} {(d.total_kwh * tariff).toFixed(2)}</td>
                    <td className="py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 bg-surface-300 rounded-full overflow-hidden">
                          <div className="h-full bg-lime-500 rounded-full" style={{ width: `${share}%` }} />
                        </div>
                        <span className="text-xs text-slate-500">{share.toFixed(1)}%</span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Export note */}
        <div className="card-sm flex items-center justify-between">
          <p className="text-xs text-slate-500">
            Export this report as CSV for offline analysis and audit documentation.
          </p>
          <button
            className="btn-secondary text-xs"
            onClick={() => {
              const rows = [
                ['Device', 'Category', 'Total kWh', 'Avg Power (W)', 'Est Cost'],
                ...devices.map((d) => [d.device_name, d.category, d.total_kwh.toFixed(4), d.avg_power.toFixed(2), (d.total_kwh * tariff).toFixed(2)])
              ]
              const csv = rows.map((r) => r.join(',')).join('\n')
              const blob = new Blob([csv], { type: 'text/csv' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url; a.download = `energyiq-report-${new Date().toISOString().slice(0,10)}.csv`
              a.click()
            }}
          >
            Export CSV
          </button>
        </div>
      </div>
    </div>
  )
}
