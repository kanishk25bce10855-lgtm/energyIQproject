export const fmt = {
  power: (w: number) => {
    if (w >= 1000) return `${(w / 1000).toFixed(2)} kW`
    return `${w.toFixed(1)} W`
  },
  energy: (kwh: number) => `${kwh.toFixed(3)} kWh`,
  currency: (amount: number, currency = 'PHP') =>
    `${currency} ${amount.toFixed(2)}`,
  pct: (n: number, decimals = 1) => `${n >= 0 ? '+' : ''}${n.toFixed(decimals)}%`,
  voltage: (v: number) => `${v.toFixed(1)} V`,
  current: (a: number) => `${a.toFixed(3)} A`,
  pf: (pf: number) => pf.toFixed(3),
  freq: (hz: number) => `${hz.toFixed(1)} Hz`,
  score: (n: number) => n.toFixed(1),
  timestamp: (ts: string) =>
    new Date(ts).toLocaleString('en-PH', {
      month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit',
    }),
  date: (ts: string) =>
    new Date(ts).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }),
  relativeTime: (ts: string) => {
    const diff = Date.now() - new Date(ts).getTime()
    const s = Math.floor(diff / 1000)
    if (s < 60) return `${s}s ago`
    const m = Math.floor(s / 60)
    if (m < 60) return `${m}m ago`
    const h = Math.floor(m / 60)
    return `${h}h ago`
  },
}

export const severityColor = (s: string) => {
  switch (s) {
    case 'critical': return 'text-red-400'
    case 'high':     return 'text-orange-400'
    case 'medium':   return 'text-yellow-400'
    default:         return 'text-slate-400'
  }
}

export const severityBadge = (s: string) => {
  switch (s) {
    case 'critical': return 'badge-red'
    case 'high':     return 'badge-orange'
    case 'medium':   return 'badge-orange'
    default:         return 'badge-gray'
  }
}

export const categoryIcon = (cat: string): string => {
  switch (cat.toLowerCase()) {
    case 'hvac':        return '❄️'
    case 'appliance':   return '🏠'
    case 'lighting':    return '💡'
    case 'electronics': return '💻'
    default:            return '⚡'
  }
}
