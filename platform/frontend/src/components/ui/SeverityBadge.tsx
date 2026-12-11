import clsx from 'clsx'

export function SeverityBadge({ severity }: { severity: string }) {
  const cls = {
    critical: 'badge-red',
    high:     'badge-orange',
    medium:   'bg-yellow-400/10 text-yellow-400 border border-yellow-400/20 badge',
    low:      'badge-gray',
  }[severity] ?? 'badge-gray'

  return <span className={cls}>{severity}</span>
}
