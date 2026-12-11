import clsx from 'clsx'

interface Props {
  online: boolean
  label?: string
  pulse?: boolean
}

export function StatusBadge({ online, label, pulse = true }: Props) {
  return (
    <span className={clsx(
      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border',
      online
        ? 'bg-lime-500/10 text-lime-400 border-lime-500/20'
        : 'bg-slate-500/10 text-slate-400 border-slate-500/20',
    )}>
      <span className={clsx(
        'w-1.5 h-1.5 rounded-full',
        online ? 'bg-lime-400' : 'bg-slate-500',
        online && pulse ? 'animate-pulse' : '',
      )} />
      {label || (online ? 'Online' : 'Offline')}
    </span>
  )
}

interface DataSourceBadgeProps {
  source: string
}

export function DataSourceBadge({ source }: DataSourceBadgeProps) {
  const isHardware = source === 'hardware'
  return (
    <span className={clsx(
      'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border',
      isHardware
        ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
        : 'bg-purple-500/10 text-purple-400 border-purple-500/20',
    )}>
      <span className={clsx(
        'w-1.5 h-1.5 rounded-full',
        isHardware ? 'bg-blue-400' : 'bg-purple-400',
      )} />
      {isHardware ? 'ESP32 Hardware' : 'Simulated'}
    </span>
  )
}
