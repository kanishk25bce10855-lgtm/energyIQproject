import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { BrainCircuit, RefreshCw, CheckCircle, AlertTriangle } from 'lucide-react'
import toast from 'react-hot-toast'
import { TopBar } from '../components/layout/TopBar'
import { PageLoader } from '../components/ui/LoadingSpinner'
import { mlApi } from '../api/client'

function ConfusionMatrix({ matrix }: { matrix: number[][] }) {
  if (!matrix || matrix.length < 2) return null
  const [[tn, fp], [fn, tp]] = matrix
  const total = tn + fp + fn + tp
  return (
    <div>
      <p className="metric-label mb-3">Confusion Matrix</p>
      <div className="grid grid-cols-2 gap-1 w-56">
        {[
          { label: 'True Neg.', value: tn, color: 'text-lime-400', bg: 'bg-lime-500/10' },
          { label: 'False Pos.', value: fp, color: 'text-red-400', bg: 'bg-red-500/10' },
          { label: 'False Neg.', value: fn, color: 'text-orange-400', bg: 'bg-orange-500/10' },
          { label: 'True Pos.', value: tp, color: 'text-lime-400', bg: 'bg-lime-500/10' },
        ].map(({ label, value, color, bg }) => (
          <div key={label} className={`${bg} rounded-lg p-3 text-center`}>
            <p className={`text-lg font-bold font-mono ${color}`}>{value}</p>
            <p className="text-[10px] text-slate-500 mt-0.5">{label}</p>
            <p className="text-[10px] text-slate-600">{total > 0 ? ((value/total)*100).toFixed(1) : 0}%</p>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-slate-600 mt-2">Rows: Actual · Cols: Predicted</p>
    </div>
  )
}

function MetricBar({ label, value, good = 0.8 }: { label: string; value: number; good?: number }) {
  const pct = Math.round(value * 100)
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-slate-400">{label}</span>
        <span className={`font-mono font-medium ${value >= good ? 'text-lime-400' : value >= 0.6 ? 'text-yellow-400' : 'text-red-400'}`}>
          {pct}%
        </span>
      </div>
      <div className="h-1.5 bg-surface-300 rounded-full overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className={`h-full rounded-full ${value >= good ? 'bg-lime-500' : value >= 0.6 ? 'bg-yellow-500' : 'bg-red-500'}`}
        />
      </div>
    </div>
  )
}

export default function MLModels() {
  const [status, setStatus] = useState<any>(null)
  const [history, setHistory] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [training, setTraining] = useState(false)

  const load = async () => {
    const [s, h] = await Promise.all([mlApi.status(), mlApi.history()])
    setStatus(s.data)
    setHistory(h.data)
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function handleTrain() {
    setTraining(true)
    try {
      await mlApi.train()
      toast.success('Training started — this may take a moment')
      setTimeout(load, 4000)
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Training failed')
    } finally {
      setTraining(false)
    }
  }

  if (loading) return <><TopBar title="ML Models" /><PageLoader /></>

  const m = status?.latest_metric

  return (
    <div>
      <TopBar title="Machine Learning Models" subtitle="Anomaly detection model status and evaluation" />
      <div className="p-6 space-y-6">

        {/* Model status */}
        <div className="card flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className={`p-3 rounded-xl ${status?.is_trained ? 'bg-lime-500/10' : 'bg-slate-500/10'}`}>
              <BrainCircuit className={`w-6 h-6 ${status?.is_trained ? 'text-lime-400' : 'text-slate-500'}`} />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-200">
                {status?.is_trained ? 'Hybrid Isolation Forest — Active' : 'Model not yet trained'}
              </p>
              {m && (
                <p className="text-xs text-slate-500 mt-0.5">
                  Trained {new Date(m.trained_at).toLocaleString()} ·
                  {m.training_samples} train / {m.test_samples} test samples
                </p>
              )}
            </div>
          </div>
          <button
            onClick={handleTrain}
            disabled={training || status?.training_in_progress}
            className="btn-secondary"
          >
            <RefreshCw className={`w-4 h-4 ${training ? 'animate-spin' : ''}`} />
            {training ? 'Training…' : 'Retrain Model'}
          </button>
        </div>

        {/* Architecture description */}
        <div className="card">
          <h2 className="text-sm font-semibold text-slate-200 mb-4">Detection Architecture</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                method: 'Rule-Based',
                color: 'border-orange-500/30 bg-orange-500/5',
                badge: 'text-orange-400',
                rules: [
                  'Power > 1.5× expected (schedule-hour baseline)',
                  'Active consumption during inactive schedule',
                  'Unexpected load at 01:00–05:00',
                ],
              },
              {
                method: 'Z-Score Statistical',
                color: 'border-blue-500/30 bg-blue-500/5',
                badge: 'text-blue-400',
                rules: [
                  'Z-score threshold: |z| > 3.0',
                  'Grouped by device × schedule × hour',
                  'Group std deviation baseline',
                ],
              },
              {
                method: 'Isolation Forest',
                color: 'border-purple-500/30 bg-purple-500/5',
                badge: 'text-purple-400',
                rules: [
                  'n_estimators=200, contamination=5%',
                  'Features: power, V, I, PF, hour, weekday, rolling mean/std',
                  'Scores each reading as normal/anomalous',
                ],
              },
            ].map(({ method, color, badge, rules }) => (
              <div key={method} className={`rounded-xl border p-4 ${color}`}>
                <p className={`text-sm font-semibold mb-3 ${badge}`}>{method}</p>
                <ul className="space-y-1.5">
                  {rules.map((r) => (
                    <li key={r} className="flex items-start gap-2 text-xs text-slate-400">
                      <span className="mt-0.5 text-slate-600">·</span>{r}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-4 p-3 rounded-lg bg-surface-300 border border-border text-xs text-slate-400">
            <strong className="text-slate-300">Hybrid Majority Vote:</strong> A reading is flagged as anomalous
            only if at least 2 of the 3 methods agree. This reduces false positives while maintaining sensitivity.
          </div>
        </div>

        {m && (
          <>
            {/* Evaluation metrics */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="card space-y-4">
                <h2 className="text-sm font-semibold text-slate-200">Evaluation Metrics</h2>
                <MetricBar label="Accuracy"           value={m.accuracy} />
                <MetricBar label="Precision"          value={m.precision} />
                <MetricBar label="Recall"             value={m.recall} />
                <MetricBar label="F1-Score"           value={m.f1_score} />
                <MetricBar label="True Positive Rate" value={m.recall} />
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">False Positive Rate</span>
                    <span className="font-mono text-red-400">{(m.false_positive_rate * 100).toFixed(1)}%</span>
                  </div>
                  <div className="h-1.5 bg-surface-300 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${m.false_positive_rate * 100}%` }}
                      className="h-full rounded-full bg-red-500"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 pt-1">
                  Evaluated on a chronological held-out 20% split with baselines learned from training data only. Results are for synthetic readings, not field performance.
                </p>
              </div>

              <div className="card">
                <h2 className="text-sm font-semibold text-slate-200 mb-4">Confusion Matrix</h2>
                <ConfusionMatrix matrix={m.confusion_matrix} />
              </div>
            </div>

            {/* Features */}
            <div className="card">
              <h2 className="text-sm font-semibold text-slate-200 mb-3">Feature Engineering</h2>
              <div className="flex flex-wrap gap-2">
                {['power (W)', 'voltage (V)', 'current (A)', 'power_factor', 'hour_of_day',
                  'day_of_week', 'is_weekend', 'rolling_mean_power (12-window)', 'rolling_std_power',
                  'deviation_from_group_mean'
                ].map((f) => (
                  <span key={f} className="px-2 py-1 rounded-md bg-surface-300 border border-border text-xs text-slate-400 font-mono">
                    {f}
                  </span>
                ))}
              </div>
            </div>
          </>
        )}

        {!m && !status?.is_trained && (
          <div className="card text-center py-10">
            <AlertTriangle className="w-10 h-10 text-slate-600 mx-auto mb-3" />
            <p className="text-slate-400 text-sm">Model not trained yet.</p>
            <p className="text-slate-600 text-xs mt-1">The model is auto-trained on startup from seeded data. Click Retrain to force a new training run.</p>
          </div>
        )}

        {/* History */}
        {history.length > 1 && (
          <div className="card overflow-x-auto">
            <h2 className="text-sm font-semibold text-slate-200 mb-4">Training History</h2>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left border-b border-border">
                  <th className="pb-2 pr-4 metric-label">Trained At</th>
                  <th className="pb-2 pr-4 metric-label">Accuracy</th>
                  <th className="pb-2 pr-4 metric-label">Precision</th>
                  <th className="pb-2 pr-4 metric-label">Recall</th>
                  <th className="pb-2 pr-4 metric-label">F1</th>
                  <th className="pb-2 metric-label">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {history.map((h) => (
                  <tr key={h.id} className="text-slate-300">
                    <td className="py-2 pr-4 font-mono text-slate-500">{new Date(h.trained_at).toLocaleString()}</td>
                    <td className="py-2 pr-4 font-mono">{(h.accuracy * 100).toFixed(1)}%</td>
                    <td className="py-2 pr-4 font-mono">{(h.precision * 100).toFixed(1)}%</td>
                    <td className="py-2 pr-4 font-mono">{(h.recall * 100).toFixed(1)}%</td>
                    <td className="py-2 pr-4 font-mono">{(h.f1_score * 100).toFixed(1)}%</td>
                    <td className="py-2">
                      {h.is_active
                        ? <span className="badge-green">Active</span>
                        : <span className="badge-gray">Superseded</span>
                      }
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
