import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Lightbulb, TrendingDown } from 'lucide-react'
import { TopBar } from '../components/layout/TopBar'
import { PageLoader } from '../components/ui/LoadingSpinner'
import { EmptyState } from '../components/ui/EmptyState'
import { analyticsApi } from '../api/client'
import { useAuthStore } from '../store/authStore'
import type { Recommendation } from '../types'

const priorityStyle: Record<string, string> = {
  high:   'border-orange-500/30 bg-orange-500/5',
  medium: 'border-blue-500/20 bg-blue-500/5',
  low:    'border-border',
}

const priorityBadge: Record<string, string> = {
  high:   'badge-orange',
  medium: 'badge-blue',
  low:    'badge-gray',
}

export default function Recommendations() {
  const user = useAuthStore((s) => s.user)
  const [recs, setRecs] = useState<Recommendation[]>([])
  const [loading, setLoading] = useState(true)
  const currency = user?.tariff_currency ?? 'PHP'

  useEffect(() => {
    analyticsApi.recommendations()
      .then((r) => setRecs(r.data))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <><TopBar title="Recommendations" /><PageLoader /></>

  const totalSavingsKwh = recs.reduce((s, r) => s + r.estimated_savings_kwh, 0)
  const totalSavingsCost = recs.reduce((s, r) => s + r.estimated_savings_cost, 0)

  return (
    <div>
      <TopBar title="Energy Saving Recommendations" subtitle="Data-driven efficiency opportunities" />
      <div className="p-6 space-y-5">

        {recs.length > 0 && (
          <div className="grid grid-cols-2 gap-4">
            <div className="card">
              <p className="metric-label mb-2">Potential Savings</p>
              <p className="text-2xl font-bold font-mono text-lime-400">{totalSavingsKwh.toFixed(3)} kWh</p>
              <p className="text-xs text-slate-500 mt-0.5">per week (estimated)</p>
            </div>
            <div className="card">
              <p className="metric-label mb-2">Estimated Cost Reduction</p>
              <p className="text-2xl font-bold font-mono text-lime-400">{currency} {totalSavingsCost.toFixed(2)}</p>
              <p className="text-xs text-slate-500 mt-0.5">per week (estimated)</p>
            </div>
          </div>
        )}

        <div className="p-3 rounded-lg bg-surface-50 border border-border text-xs text-slate-500">
          Savings estimates are calculated from historical usage data using explicitly stated assumptions.
          Actual savings depend on device usage patterns and cannot be guaranteed.
        </div>

        {recs.length === 0
          ? <EmptyState
              icon={<Lightbulb className="w-10 h-10" />}
              title="No recommendations yet"
              description="Recommendations are generated from historical consumption data. Run the simulation for a few minutes to build a baseline."
            />
          : (
            <div className="space-y-3">
              {recs.map((r, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className={`card border ${priorityStyle[r.priority] ?? 'border-border'}`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-lg bg-lime-500/10 mt-0.5">
                        <Lightbulb className="w-4 h-4 text-lime-400" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <p className="text-sm font-semibold text-slate-200">{r.title}</p>
                          <span className={priorityBadge[r.priority] ?? 'badge-gray'}>{r.priority}</span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">{r.description}</p>
                        {r.device_name && (
                          <p className="text-xs text-slate-600 mt-1.5">Device: <span className="text-slate-400">{r.device_name}</span></p>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs text-slate-500 mb-0.5">Est. savings</p>
                      <p className="text-sm font-mono font-semibold text-lime-400">
                        {r.estimated_savings_kwh.toFixed(3)} kWh
                      </p>
                      <p className="text-xs text-slate-500">
                        {currency} {r.estimated_savings_cost.toFixed(2)}/wk
                      </p>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )
        }
      </div>
    </div>
  )
}
