import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Play, Square, FlaskConical, Zap, AlertTriangle } from 'lucide-react'
import toast from 'react-hot-toast'
import { TopBar } from '../components/layout/TopBar'
import { DataSourceBadge } from '../components/ui/StatusBadge'
import { simulationApi } from '../api/client'
import type { SimulationStatus } from '../types'

const SCENARIO_META: Record<string, { icon: string; color: string; desc: string }> = {
  normal:           { icon: '🏠', color: 'border-lime-500/30 bg-lime-500/5',   desc: 'Realistic household consumption with minimal anomalies' },
  high_load:        { icon: '🔥', color: 'border-orange-500/30 bg-orange-500/5', desc: 'Peak summer load with elevated spike probability' },
  fault_simulation: { icon: '⚡', color: 'border-red-500/30 bg-red-500/5',      desc: 'High anomaly injection rate — for testing detection accuracy' },
  night_audit:      { icon: '🌙', color: 'border-blue-500/30 bg-blue-500/5',     desc: 'Focus on unexpected nighttime loads and standby consumption' },
}

export default function SimulationLab() {
  const [status, setStatus] = useState<SimulationStatus | null>(null)
  const [loading, setLoading] = useState(false)
  const [scenario, setScenario] = useState('normal')
  const [speed, setSpeed] = useState(1.0)

  const refresh = () => simulationApi.status().then((r) => setStatus(r.data)).catch(() => {})

  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 3000)
    return () => clearInterval(t)
  }, [])

  async function handleStart() {
    setLoading(true)
    try {
      await simulationApi.start(scenario, speed)
      toast.success('Simulation started')
      refresh()
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to start')
    } finally {
      setLoading(false)
    }
  }

  async function handleStop() {
    setLoading(true)
    try {
      const res = await simulationApi.stop()
      toast.success(`Simulation stopped — ${res.data.readings_generated} readings generated`)
      refresh()
    } catch {
      toast.error('Failed to stop')
    } finally {
      setLoading(false)
    }
  }

  const isRunning = status?.is_running ?? false

  return (
    <div>
      <TopBar title="Simulation Laboratory" subtitle="Generate realistic sensor data for testing" />
      <div className="p-6 space-y-6">

        {/* Status banner */}
        <div className={`card-sm flex items-center justify-between ${isRunning ? 'border-lime-500/30' : ''}`}>
          <div className="flex items-center gap-3">
            <div className={`w-2.5 h-2.5 rounded-full ${isRunning ? 'bg-lime-400 live-ring' : 'bg-slate-600'}`} />
            <div>
              <p className="text-sm font-medium text-slate-200">
                {isRunning ? `Simulation running — ${status?.scenario}` : 'Simulation stopped'}
              </p>
              {isRunning && (
                <p className="text-xs text-slate-500">
                  {status?.readings_count ?? 0} readings generated · speed ×{status?.speed}
                </p>
              )}
            </div>
          </div>
          <DataSourceBadge source="simulation" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Controls */}
          <div className="space-y-5">
            <div className="card">
              <h2 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-lime-400" />
                Simulation Controls
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="metric-label block mb-2">Simulation Speed</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="range" min={0.5} max={5} step={0.5}
                      value={speed}
                      disabled={isRunning}
                      onChange={(e) => setSpeed(Number(e.target.value))}
                      className="flex-1 accent-lime-500"
                    />
                    <span className="font-mono text-sm text-lime-400 w-12 text-right">×{speed}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    ×1 = one reading every 2 seconds · ×5 = one every 0.4 seconds
                  </p>
                </div>

                <div className="flex gap-3 pt-2">
                  {!isRunning ? (
                    <button
                      onClick={handleStart}
                      disabled={loading}
                      className="btn-primary flex-1 justify-center py-2.5"
                    >
                      <Play className="w-4 h-4" />
                      Start Simulation
                    </button>
                  ) : (
                    <button
                      onClick={handleStop}
                      disabled={loading}
                      className="btn-danger flex-1 justify-center py-2.5"
                    >
                      <Square className="w-4 h-4" />
                      Stop Simulation
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Notes */}
            <div className="card border-blue-500/20 bg-blue-500/5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-blue-400 mt-0.5 shrink-0" />
                <div className="text-xs text-slate-400 space-y-1">
                  <p><strong className="text-slate-300">Simulation pipeline:</strong> Generated readings are saved and checked by the app's anomaly detector.</p>
                  <p><strong className="text-slate-300">Synthetic evaluation:</strong> Injected anomalies carry <code className="text-lime-400">label=1</code>. Model metrics use held-out simulated data and do not represent real campus equipment.</p>
                  <p><strong className="text-slate-300">Hardware is optional:</strong> This campus demo runs without a meter. The Hardware page is a prototype reference; real device support needs a compatible gateway and additional backend/network security work.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Scenario selection */}
          <div className="card">
            <h2 className="text-sm font-semibold text-slate-200 mb-4">Test Scenarios</h2>
            <div className="space-y-3">
              {status && Object.entries(status.scenarios_available).map(([key, desc]) => {
                const meta = SCENARIO_META[key] ?? { icon: '⚙️', color: 'border-border', desc }
                return (
                  <motion.button
                    key={key}
                    whileHover={{ scale: 1.01 }}
                    onClick={() => !isRunning && setScenario(key)}
                    disabled={isRunning}
                    className={`w-full text-left p-4 rounded-xl border transition-all ${
                      scenario === key ? meta.color + ' border-opacity-100' : 'border-border hover:border-border-light'
                    } ${isRunning ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-xl">{meta.icon}</span>
                      <div>
                        <p className={`text-sm font-medium ${scenario === key ? 'text-slate-100' : 'text-slate-300'}`}>
                          {key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">{meta.desc}</p>
                      </div>
                      {scenario === key && (
                        <div className="ml-auto w-2 h-2 rounded-full bg-lime-400" />
                      )}
                    </div>
                  </motion.button>
                )
              })}
            </div>
          </div>
        </div>

        {/* Live counter */}
        {isRunning && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="card text-center py-6"
          >
            <p className="text-xs text-slate-500 mb-1">Readings generated this session</p>
            <motion.p
              key={status?.readings_count}
              initial={{ scale: 1.05 }}
              animate={{ scale: 1 }}
              className="text-5xl font-bold font-mono text-lime-400"
            >
              {status?.readings_count?.toLocaleString() ?? 0}
            </motion.p>
            <p className="text-xs text-slate-600 mt-1">
              All readings are stored to the database and processed for anomaly detection
            </p>
          </motion.div>
        )}
      </div>
    </div>
  )
}
