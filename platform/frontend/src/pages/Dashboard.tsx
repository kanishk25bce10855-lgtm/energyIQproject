import { useEffect, useState, useCallback } from 'react'
import { motion } from 'framer-motion'
import {
  Zap, TrendingUp, AlertTriangle, DollarSign,
  Activity, BarChart3, Shield, Thermometer,
} from 'lucide-react'
import { TopBar } from '../components/layout/TopBar'
import { MetricCard } from '../components/ui/MetricCard'
import { PowerChart } from '../components/charts/PowerChart'
import { DailyBarChart } from '../components/charts/DailyBarChart'
import { HourlyHeatmap } from '../components/charts/HourlyHeatmap'
import { DevicePieChart } from '../components/charts/DevicePieChart'
import { PageLoader } from '../components/ui/LoadingSpinner'
import { SeverityBadge } from '../components/ui/SeverityBadge'
import { useWebSocket } from '../hooks/useWebSocket'
import { useAuthStore } from '../store/authStore'
import { analyticsApi, anomaliesApi } from '../api/client'
import { fmt } from '../utils/format'
import type { DashboardSummary, TimeSeriesPoint, DailyPoint, HourlyPoint, DeviceConsumption, Anomaly } from '../types'

export default function Dashboard() {
  const user = useAuthStore((s) => s.user)
  const { lastMessage } = useWebSocket()
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [timeseries, setTimeseries] = useState<TimeSeriesPoint[]>([])
  const [daily, setDaily] = useState<DailyPoint[]>([])
  const [hourly, setHourly] = useState<HourlyPoint[]>([])
  const [devices, setDevices] = useState<DeviceConsumption[]>([])
  const [recentAnomalies, setRecentAnomalies] = useState<Anomaly[]>([])
  const [liveReading, setLiveReading] = useState<{ power: number; voltage: number; current: number } | null>(null)

  const load = useCallback(async () => {
    try {
      const [sumRes, tsRes, dailyRes, hourlyRes, devRes, anomRes] = await Promise.all([
        analyticsApi.dashboard(),
        analyticsApi.timeseries(24),
        analyticsApi.daily(14),
        analyticsApi.hourly(7),
        analyticsApi.devices(7),
        anomaliesApi.list({ hours: 24, limit: 5 }),
      ])
      setSummary(sumRes.data)
      setTimeseries(tsRes.data)
      setDaily(dailyRes.data)
      setHourly(hourlyRes.data)
      setDevices(devRes.data)
      setRecentAnomalies(anomRes.data)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // Reflect live WS updates
  useEffect(() => {
    if (lastMessage) {
      setLiveReading({ power: lastMessage.total_power, voltage: lastMessage.voltage, current: lastMessage.current })
      setTimeseries((prev) => {
        const updated = [...prev, { timestamp: lastMessage.timestamp, power: lastMessage.total_power }]
        return updated.slice(-120)
      })
    }
  }, [lastMessage])

  if (loading) return <><TopBar title="Overview" /><PageLoader /></>

  const power = liveReading?.power ?? summary?.current_power_w ?? 0
  const currency = user?.tariff_currency ?? 'PHP'

  return (
    <div>
      <TopBar title="Overview Dashboard" subtitle="Real-time energy intelligence" />
      <div className="p-6 space-y-6">

        {/* KPI Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
          <MetricCard
            label="Current Power"
            value={fmt.power(power)}
            icon={<Zap className="w-4 h-4" />}
            accent="green"
            size="lg"
            className="lg:col-span-1"
          />
          <MetricCard
            label="Energy Today"
            value={summary?.energy_today_kwh.toFixed(3) ?? '0.000'}
            unit="kWh"
            icon={<Activity className="w-4 h-4" />}
            accent="blue"
          />
          <MetricCard
            label="Cost Today"
            value={`${currency} ${summary?.cost_today.toFixed(2) ?? '0.00'}`}
            icon={<DollarSign className="w-4 h-4" />}
            accent="default"
          />
          <MetricCard
            label="Anomalies (24h)"
            value={summary?.anomaly_count_24h ?? 0}
            icon={<AlertTriangle className="w-4 h-4" />}
            accent={(summary?.anomaly_count_24h ?? 0) > 0 ? 'orange' : 'default'}
          />
          <MetricCard
            label="Efficiency Score"
            value={`${summary?.efficiency_score.toFixed(1) ?? '0'}%`}
            icon={<Shield className="w-4 h-4" />}
            accent={(summary?.efficiency_score ?? 0) > 70 ? 'green' : 'orange'}
          />
        </div>

        {/* Secondary metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <MetricCard label="Voltage"       value={fmt.voltage(liveReading ? summary?.voltage_v ?? 0 : summary?.voltage_v ?? 0)} accent="default" size="sm" />
          <MetricCard label="Current"       value={fmt.current(summary?.current_a ?? 0)} accent="default" size="sm" />
          <MetricCard label="Peak Power"    value={fmt.power(summary?.peak_power_w ?? 0)} accent="default" size="sm" />
          <MetricCard label="Avg Power"     value={fmt.power(summary?.avg_power_w ?? 0)} accent="default" size="sm" />
        </div>

        {/* Charts row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="card lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-medium text-slate-200">Real-Time Power Consumption</h2>
              <span className="text-xs text-slate-500">Last 24 h</span>
            </div>
            <PowerChart data={timeseries} height={220} />
          </div>

          <div className="card">
            <h2 className="text-sm font-medium text-slate-200 mb-4">Device Breakdown</h2>
            {devices.length > 0
              ? <DevicePieChart data={devices} height={220} />
              : <div className="h-52 flex items-center justify-center text-slate-600 text-sm">No device data</div>
            }
          </div>
        </div>

        {/* Daily + Hourly */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card">
            <h2 className="text-sm font-medium text-slate-200 mb-4">Daily Energy Consumption</h2>
            <DailyBarChart data={daily} height={180} valueKey="total_kwh" />
          </div>
          <div className="card">
            <h2 className="text-sm font-medium text-slate-200 mb-4">Hourly Consumption Profile</h2>
            <HourlyHeatmap data={hourly} height={180} />
          </div>
        </div>

        {/* Recent Anomalies */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-medium text-slate-200">Recent Anomalies</h2>
            <a href="/anomalies" className="text-xs text-lime-400 hover:underline">View all →</a>
          </div>
          {recentAnomalies.length === 0 ? (
            <div className="text-center py-8 text-slate-500 text-sm">No anomalies detected in the last 24 hours</div>
          ) : (
            <div className="space-y-2">
              {recentAnomalies.map((a) => (
                <motion.div
                  key={a.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="flex items-center justify-between p-3 rounded-lg bg-surface-300 border border-border"
                >
                  <div className="flex items-center gap-3">
                    <SeverityBadge severity={a.severity} />
                    <div>
                      <p className="text-xs font-medium text-slate-200">{a.device_name}</p>
                      <p className="text-[11px] text-slate-500">{fmt.timestamp(a.timestamp)}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-mono text-orange-400">{a.observed_power.toFixed(1)} W</p>
                    <p className="text-[11px] text-slate-500">expected {a.expected_power.toFixed(1)} W</p>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* Weekly summary */}
        <div className="grid grid-cols-2 gap-4">
          <div className="card-sm flex items-center gap-4">
            <div className="p-3 rounded-lg bg-blue-500/10">
              <TrendingUp className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <p className="metric-label">Weekly Consumption</p>
              <p className="text-xl font-semibold font-mono text-slate-100">
                {summary?.weekly_kwh.toFixed(2) ?? '0'} kWh
              </p>
            </div>
          </div>
          <div className="card-sm flex items-center gap-4">
            <div className="p-3 rounded-lg bg-lime-500/10">
              <DollarSign className="w-5 h-5 text-lime-400" />
            </div>
            <div>
              <p className="metric-label">Weekly Cost</p>
              <p className="text-xl font-semibold font-mono text-slate-100">
                {currency} {summary?.weekly_cost.toFixed(2) ?? '0'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
