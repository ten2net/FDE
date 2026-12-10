const STYLES: Record<string, string> = {
  ACTIVE: 'text-[var(--color-active-ok)] border-[var(--color-active-ok)]/40 bg-[var(--color-active-ok)]/10',
  READY: 'text-[var(--color-active-ready)] border-[var(--color-active-ready)]/40 bg-[var(--color-active-ready)]/10',
  SYNC: 'text-[var(--color-active-warn)] border-[var(--color-active-warn)]/40 bg-[var(--color-active-warn)]/10',
}

export function StatusBadge({ status }: { status: string }) {
  const style = STYLES[status] ?? 'text-muted border-line bg-[var(--color-hover-bg)]'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.14em] ${style}`}
    >
      <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  )
}
