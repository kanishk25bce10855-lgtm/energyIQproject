import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts'
import type { HourlyPoint } from '../../types'
import { useThemeStore } from '../../store/themeStore'

interface Props { data: HourlyPoint[]; height?: number }

function interpolateColor(value: number, min: number, max: number, theme: 'dark' | 'light'): string {
  const t = max > min ? (value - min) / (max - min) : 0
  const start = theme === 'light' ? [220, 252, 231] : [26, 58, 26]
  const end = theme === 'light' ? [22, 101, 52] : [163, 230, 53]
  const r = Math.round(start[0] + t * (end[0] - start[0]))
  const g = Math.round(start[1] + t * (end[1] - start[1]))
  const b = Math.round(start[2] + t * (end[2] - start[2]))
  return `rgb(${r},${g},${b})`
}

export function HourlyHeatmap({ data, height = 180 }: Props) {
  const theme = useThemeStore((state) => state.theme)
  const values = data.map((d) => d.avg_power)
  const min = Math.min(...values, 0)
  const max = Math.max(...values, 1)

  const CustomTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null
    const d = payload[0].payload as HourlyPoint
    return (
      <div className="bg-surface-50 border border-border rounded-lg px-3 py-2 text-xs">
        <p className="text-slate-400">{String(d.hour).padStart(2, '0')}:00</p>
        <p className="text-lime-400 font-mono">{d.avg_power.toFixed(1)} W avg</p>
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
        <XAxis
          dataKey="hour"
          tick={{ fill: 'var(--chart-label)', fontSize: 10 }}
          tickLine={false}
          axisLine={false}
          tickFormatter={(v) => `${String(v).padStart(2, '0')}h`}
          interval={2}
        />
        <YAxis hide />
        <Tooltip content={<CustomTooltip />} />
        <Bar dataKey="avg_power" radius={[2, 2, 0, 0]} maxBarSize={22}>
          {data.map((entry, index) => (
            <Cell key={index} fill={interpolateColor(entry.avg_power, min, max, theme)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
