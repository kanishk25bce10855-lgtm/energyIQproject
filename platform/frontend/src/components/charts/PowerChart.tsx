import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis,
  CartesianGrid, Tooltip, ReferenceLine,
} from 'recharts'
import { format } from 'date-fns'
import type { TimeSeriesPoint } from '../../types'

interface Props {
  data: TimeSeriesPoint[]
  height?: number
  showGrid?: boolean
  anomalyThreshold?: number
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-surface-50 border border-border rounded-lg px-3 py-2 text-xs shadow-xl">
      <p className="text-slate-400 mb-1">{label}</p>
      <p className="text-lime-400 font-mono font-medium">{payload[0].value.toFixed(1)} W</p>
    </div>
  )
}

export function PowerChart({ data, height = 220, showGrid = true, anomalyThreshold }: Props) {
  const formatted = data.map((d) => ({
    ...d,
    time: format(new Date(d.timestamp), 'HH:mm'),
  }))

  const max = Math.max(...data.map((d) => d.power), 100)

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={formatted} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
        <defs>
          <linearGradient id="powerGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%"  stopColor="#84cc16" stopOpacity={0.3} />
            <stop offset="95%" stopColor="#84cc16" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        {showGrid && (
          <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
        )}
        <XAxis
          dataKey="time"
          tick={{ fill: 'var(--chart-label)', fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
        />
        <YAxis
          tick={{ fill: 'var(--chart-label)', fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          domain={[0, max * 1.1]}
          tickFormatter={(v) => `${v}W`}
        />
        <Tooltip content={<CustomTooltip />} />
        {anomalyThreshold && (
          <ReferenceLine
            y={anomalyThreshold}
            stroke="#f97316"
            strokeDasharray="4 4"
            label={{ value: 'Threshold', fill: '#f97316', fontSize: 10 }}
          />
        )}
        <Area
          type="monotone"
          dataKey="power"
          stroke="#84cc16"
          strokeWidth={1.5}
          fill="url(#powerGrad)"
          dot={false}
          activeDot={{ r: 3, fill: '#84cc16', stroke: 'rgb(var(--color-surface-200))', strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
