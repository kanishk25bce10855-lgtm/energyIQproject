import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, Cell,
} from 'recharts'
import type { DailyPoint } from '../../types'

interface Props {
  data: DailyPoint[]
  height?: number
  valueKey?: 'total_kwh' | 'avg_power' | 'peak_power'
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-surface-50 border border-border rounded-lg px-3 py-2 text-xs shadow-xl">
      <p className="text-slate-400 mb-1">{label}</p>
      {payload.map((p: any, i: number) => (
        <p key={i} style={{ color: p.fill }} className="font-mono font-medium">
          {p.value.toFixed(3)} {p.name === 'total_kwh' ? 'kWh' : 'W'}
        </p>
      ))}
    </div>
  )
}

export function DailyBarChart({ data, height = 200, valueKey = 'total_kwh' }: Props) {
  const max = Math.max(...data.map((d) => d[valueKey] ?? 0), 1)
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
        <XAxis
          dataKey="date"
          tick={{ fill: 'var(--chart-label)', fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          tickFormatter={(v) => new Date(v).toLocaleDateString('en', { month: 'short', day: 'numeric' })}
          interval="preserveStartEnd"
        />
        <YAxis
          tick={{ fill: 'var(--chart-label)', fontSize: 11 }}
          tickLine={false}
          axisLine={false}
          domain={[0, max * 1.1]}
        />
        <Tooltip content={<CustomTooltip />} />
        <Bar dataKey={valueKey} radius={[3, 3, 0, 0]} maxBarSize={28}>
          {data.map((_, index) => (
            <Cell
              key={index}
              fill={index === data.length - 1 ? '#a3e635' : 'var(--chart-muted-bar)'}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
