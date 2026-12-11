import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Activity, Zap, Gauge, Radio } from 'lucide-react'
import { TopBar } from '../components/layout/TopBar'
import { PowerChart } from '../components/charts/PowerChart'
import { StatusBadge, DataSourceBadge } from '../components/ui/StatusBadge'
import { useWebSocket } from '../hooks/useWebSocket'
import { readingsApi } from '../api/client'
import { fmt } from '../utils/format'
import type { TimeSeriesPoint } from '../types'

interface LiveMetrics {
  voltage: number; current: number; power: number
  apparent_power: number; power_factor: number
  frequency: number; energy_kwh: number; data_source: string
}

function AnimatedMetric({ value, label, unit, color = 'text-slate-100' }: {
  value: string; label: string; unit?: string; color?: string
}) {
  return (
    <div className="card text-center">
      <p className="metric-label mb-2">{label}</p>
      <AnimatePresence mode="wait">
        <motion.div
          key={value}
          initial={{ opacity: 0.4, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className={`text-2xl font-bold font-mono ${color}`}
        >
          {value}
        </motion.div>
      </AnimatePresence>
      {unit && <p className="text-xs text-slate-600 mt-0.5">{unit}</p>}
    </div>
  )
}

export default function LiveMonitor() {
  const { lastMessage, connected } = useWebSocket()
  const [metrics, setMetrics] = useState<LiveMetrics | null>(null)
  const [history, setHistory] = useState<TimeSeriesPoint[]>([])
  const [cumulativeKwh, setCumulativeKwh] = useState(0)

  // Load initial history
  useEffect(() => {
    readingsApi.list(2, 120).then((res) => {
      const pts = res.data.map((r: any) => ({
        timestamp: r.timestamp,
        power: r.power,
      }))
      setHistory(pts)
    }).catch(() => {})
  }, [])

  // Live updates from WS
  useEffect(() => {
    if (lastMessage) {
      setMetrics({
        voltage: lastMessage.voltage,
        current: lastMessage.current,
        power: lastMessage.total_power,
        apparent_power: lastMessage.total_power / (lastMessage.power_factor || 1),
        power_factor: lastMessage.power_factor,
        frequency: lastMessage.frequency,
        energy_kwh: lastMessage.total_power / 1000 / 1800,
        data_source: lastMessage.data_source,
      })
      setHistory((prev) => {
        const updated = [...prev, { timestamp: lastMessage.timestamp, power: lastMessage.total_power }]
        return updated.slice(-200)
      })
      setCumulativeKwh((prev) => prev + lastMessage.total_power / 1000 / 1800)
    }
  }, [lastMessage])

  const m = metrics

  return (
    <div>
      <TopBar title="Live Energy Monitor" subtitle="Real-time sensor readings" />
      <div className="p-6 space-y-5">

        {/* Connection status banner */}
        <div className="card-sm flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`w-2.5 h-2.5 rounded-full live-ring ${connected ? 'bg-lime-400' : 'bg-slate-500'}`} />
            <span className="text-sm font-medium text-slate-200">
              {connected ? 'Connected — receiving live data' : 'Connecting to server…'}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge online={connected} />
            {m && <DataSourceBadge source={m.data_source} />}
          </div>
        </div>

        {/* Primary metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <AnimatedMetric
            label="Active Power" unit="Watts"
            value={m ? m.power.toFixed(1) : '—'}
            color="text-lime-400"
          />
          <AnimatedMetric
            label="Voltage" unit="Volts"
            value={m ? m.voltage.toFixed(1) : '—'}
            color="text-blue-400"
          />
          <AnimatedMetric
            label="Current" unit="Amperes"
            value={m ? m.current.toFixed(3) : '—'}
            color="text-slate-100"
          />
          <AnimatedMetric
            label="Power Factor" unit="(0 – 1)"
            value={m ? m.power_factor.toFixed(3) : '—'}
            color={m && m.power_factor < 0.8 ? 'text-orange-400' : 'text-slate-100'}
          />
        </div>

        {/* Secondary metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <AnimatedMetric
            label="Apparent Power" unit="VA"
            value={m ? m.apparent_power.toFixed(1) : '—'}
          />
          <AnimatedMetric
            label="Frequency" unit="Hz"
            value={m ? m.frequency.toFixed(2) : '—'}
            color={m && Math.abs(m.frequency - 60) > 0.5 ? 'text-orange-400' : 'text-slate-100'}
          />
          <AnimatedMetric
            label="Energy (interval)" unit="kWh"
            value={m ? m.energy_kwh.toFixed(6) : '—'}
          />
          <AnimatedMetric
            label="Session Total" unit="kWh"
            value={cumulativeKwh.toFixed(4)}
            color="text-lime-400"
          />
        </div>

        {/* Live chart */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-medium text-slate-200 flex items-center gap-2">
              <Activity className="w-4 h-4 text-lime-400" />
              Live Power Trend
            </h2>
            <div className="flex items-center gap-1.5 text-xs text-lime-400">
              <span className="w-1.5 h-1.5 rounded-full bg-lime-400 animate-pulse" />
              Updating every 2s
            </div>
          </div>
          <PowerChart data={history} height={280} showGrid />
        </div>

        {/* Power quality panel */}
        {m && (
          <div className="card">
            <h2 className="text-sm font-medium text-slate-200 mb-4">Power Quality Analysis</h2>
            <div className="space-y-3">
              {[
                {
                  label: 'Power Factor',
                  value: m.power_factor,
                  max: 1,
                  good: m.power_factor >= 0.9,
                  warn: m.power_factor >= 0.8,
                  formatted: m.power_factor.toFixed(3),
                },
                {
                  label: 'Voltage Stability',
                  value: Math.max(0, 1 - Math.abs(m.voltage - 220) / 20),
                  max: 1,
                  good: Math.abs(m.voltage - 220) < 5,
                  warn: Math.abs(m.voltage - 220) < 10,
                  formatted: `${m.voltage.toFixed(1)} V (nominal 220 V)`,
                },
                {
                  label: 'Frequency Stability',
                  value: Math.max(0, 1 - Math.abs(m.frequency - 60) / 2),
                  max: 1,
                  good: Math.abs(m.frequency - 60) < 0.2,
                  warn: Math.abs(m.frequency - 60) < 0.5,
                  formatted: `${m.frequency.toFixed(2)} Hz (nominal 60 Hz)`,
                },
              ].map((item) => (
                <div key={item.label}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">{item.label}</span>
                    <span className={item.good ? 'text-lime-400' : item.warn ? 'text-yellow-400' : 'text-red-400'}>
                      {item.formatted}
                    </span>
                  </div>
                  <div className="h-1.5 bg-surface-300 rounded-full overflow-hidden">
                    <motion.div
                      animate={{ width: `${(item.value / item.max) * 100}%` }}
                      transition={{ duration: 0.3 }}
                      className={`h-full rounded-full ${
                        item.good ? 'bg-lime-500' : item.warn ? 'bg-yellow-500' : 'bg-red-500'
                      }`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
