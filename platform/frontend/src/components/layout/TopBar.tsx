import { Bell, RefreshCw } from 'lucide-react'
import { DataSourceBadge } from '../ui/StatusBadge'
import { ThemeToggle } from '../ui/ThemeToggle'
import { useWebSocket } from '../../hooks/useWebSocket'

interface Props {
  title: string
  subtitle?: string
}

export function TopBar({ title, subtitle }: Props) {
  const { connected, lastMessage } = useWebSocket()

  return (
    <header className="h-14 border-b border-border flex items-center justify-between px-6 bg-surface-100 sticky top-0 z-30">
      <div>
        <h1 className="text-sm font-semibold text-slate-100">{title}</h1>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
      </div>

      <div className="flex items-center gap-3">
        <ThemeToggle />
        <DataSourceBadge source={lastMessage?.data_source ?? 'simulation'} />
        <div className={`flex items-center gap-1.5 text-xs ${connected ? 'text-lime-400' : 'text-slate-500'}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-lime-400 animate-pulse' : 'bg-slate-500'}`} />
          {connected ? 'Live' : 'Connecting…'}
        </div>
      </div>
    </header>
  )
}
