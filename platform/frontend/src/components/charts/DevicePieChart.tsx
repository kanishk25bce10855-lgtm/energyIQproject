import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import type { DeviceConsumption } from '../../types'

const COLORS = ['#84cc16', '#3b82f6', '#f97316', '#8b5cf6', '#06b6d4', '#ec4899', '#f59e0b']

interface Props { data: DeviceConsumption[]; height?: number }

export function DevicePieChart({ data, height = 220 }: Props) {
  const CustomTooltip = ({ active, payload }: any) => {
    if (!active || !payload?.length) return null
    return (
      <div className="bg-surface-50 border border-border rounded-lg px-3 py-2 text-xs">
        <p className="text-slate-300 font-medium mb-0.5">{payload[0].name}</p>
        <p className="font-mono text-lime-400">{payload[0].value.toFixed(3)} kWh</p>
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie
          data={data}
          dataKey="total_kwh"
          nameKey="device_name"
          cx="50%"
          cy="50%"
          innerRadius={55}
          outerRadius={80}
          paddingAngle={3}
          strokeWidth={0}
        >
          {data.map((_, index) => (
            <Cell key={index} fill={COLORS[index % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip content={<CustomTooltip />} />
        <Legend
          formatter={(value) => <span style={{ color: 'var(--chart-label)', fontSize: 11 }}>{value}</span>}
          iconSize={8}
        />
      </PieChart>
    </ResponsiveContainer>
  )
}
