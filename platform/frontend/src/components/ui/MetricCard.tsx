import { type ReactNode } from 'react'
import { motion } from 'framer-motion'
import clsx from 'clsx'

interface MetricCardProps {
  label: string
  value: string | number
  unit?: string
  icon?: ReactNode
  trend?: { value: number; label: string }
  accent?: 'green' | 'orange' | 'red' | 'blue' | 'default'
  className?: string
  size?: 'sm' | 'md' | 'lg'
}

const accentClasses = {
  green:   'border-lime-500/30',
  orange:  'border-orange-500/30',
  red:     'border-red-500/30',
  blue:    'border-blue-500/30',
  default: 'border-border',
}

const iconBg = {
  green:   'bg-lime-500/10 text-lime-400',
  orange:  'bg-orange-500/10 text-orange-400',
  red:     'bg-red-500/10 text-red-400',
  blue:    'bg-blue-500/10 text-blue-400',
  default: 'bg-slate-500/10 text-slate-400',
}

export function MetricCard({
  label, value, unit, icon, trend, accent = 'default', className, size = 'md',
}: MetricCardProps) {
  const valueClass = size === 'lg'
    ? 'text-3xl font-bold'
    : size === 'sm'
    ? 'text-lg font-semibold'
    : 'text-2xl font-semibold'

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={clsx('card flex flex-col gap-3', accentClasses[accent], className)}
    >
      <div className="flex items-center justify-between">
        <span className="metric-label">{label}</span>
        {icon && (
          <span className={clsx('p-2 rounded-lg', iconBg[accent])}>
            {icon}
          </span>
        )}
      </div>
      <div className="flex items-end gap-1.5">
        <span className={clsx(valueClass, 'font-mono text-slate-100 leading-none')}>
          {value}
        </span>
        {unit && <span className="text-sm text-slate-500 mb-0.5">{unit}</span>}
      </div>
      {trend && (
        <div className={clsx(
          'text-xs font-medium flex items-center gap-1',
          trend.value >= 0 ? 'text-orange-400' : 'text-lime-400',
        )}>
          <span>{trend.value >= 0 ? '↑' : '↓'} {Math.abs(trend.value).toFixed(1)}%</span>
          <span className="text-slate-600">{trend.label}</span>
        </div>
      )}
    </motion.div>
  )
}
