import { useMemo, useState } from 'react'
import { ChevronRight, FileText, Search } from 'lucide-react'
import type { TrackStatsPayload } from '../types/graph'
import { useDashboardStore } from '../stores/dashboardStore'

export function LibraryView({
  stats,
  onOpenDoc,
}: {
  stats: TrackStatsPayload
  onOpenDoc: (path: string, trackId: string) => void
}) {
  const searchQuery = useDashboardStore((s) => s.searchQuery)
  const setSearchQuery = useDashboardStore((s) => s.setSearchQuery)
  const highlightedTrackId = useDashboardStore((s) => s.highlightedTrackId)
  const setHighlightedTrack = useDashboardStore((s) => s.setHighlightedTrack)
  const [mobileTrack, setMobileTrack] = useState<string | null>(null)

  const q = searchQuery.trim().toLowerCase()

  const filtered = useMemo(() => {
    if (!q) return stats.tracks
    return stats.tracks
      .map((track) => ({
        ...track,
        docs: track.docs.filter(
          (d) => d.title.toLowerCase().includes(q) || d.path.toLowerCase().includes(q),
        ),
      }))
      .filter((track) => track.docs.length > 0 || track.name.toLowerCase().includes(q))
  }, [stats.tracks, q])

  const activeId = highlightedTrackId ?? filtered[0]?.id ?? null
  const activeTrack = filtered.find((t) => t.id === activeId) ?? filtered[0]

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-5 md:px-8 md:py-8">
      <div className="mb-5">
        <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">知识目录</h1>
        <p className="mt-1.5 text-sm text-muted">
          {stats.trackCount} 个轨道 · {stats.docCount} 篇文档，按主题组织，随时取用。
        </p>
      </div>

      <label className="flex h-11 items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 focus-within:border-brand/50">
        <Search size={17} className="shrink-0 text-muted" />
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="搜索标题或路径…"
          className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-subtle"
          aria-label="搜索文档"
        />
        {searchQuery ? (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="text-xs text-muted hover:text-brand"
          >
            清除
          </button>
        ) : null}
      </label>

      <div className="mt-5 grid gap-4 md:grid-cols-[240px_minmax(0,1fr)] lg:gap-6">
        <div className={`${mobileTrack === '__tracks__' ? 'block' : 'hidden md:block'}`}>
          <div className="md:sticky md:top-4">
            <div className="mb-2 font-mono text-[10px] tracking-[0.16em] text-subtle">学习轨道</div>
            <div className="grid grid-cols-2 gap-2 pb-2 sm:grid-cols-3 md:flex md:max-h-[calc(100dvh-200px)] md:flex-col md:overflow-y-auto md:pb-0">
              {filtered.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => {
                    setHighlightedTrack(track.id)
                    setMobileTrack(track.id)
                  }}
                  className={`flex min-w-0 items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-[13px] transition md:w-full ${
                    activeTrack?.id === track.id
                      ? 'border-brand/40 bg-brand-soft text-brand'
                      : 'border-line bg-surface text-muted hover:border-brand/30 hover:text-ink'
                  }`}
                >
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: track.color }} />
                  <span className="min-w-0 flex-1 truncate font-medium">{track.name}</span>
                  <span className="shrink-0 font-mono text-[10px] opacity-70">{track.docCount}</span>
                </button>
              ))}
              {filtered.length === 0 ? (
                <p className="col-span-full py-6 text-center text-xs text-muted">没有匹配的轨道</p>
              ) : null}
            </div>
          </div>
        </div>

        <div className={`${mobileTrack === '__tracks__' ? 'hidden md:block' : 'block'} min-w-0`}>
          {activeTrack ? (
            <div className="rounded-xl border border-line bg-surface">
              <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: activeTrack.color }} />
                    <h2 className="truncate text-sm font-bold">{activeTrack.name}</h2>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-subtle">
                    {activeTrack.docs.length} DOCS
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileTrack('__tracks__')}
                  className="inline-flex items-center gap-1 text-xs text-brand md:hidden"
                >
                  <span className="text-base leading-none">‹</span> 切换轨道
                </button>
              </div>
              <ul className="divide-y divide-[var(--color-line)]">
                {activeTrack.docs.map((doc, i) => (
                  <li key={doc.id}>
                    <button
                      type="button"
                      onClick={() => onOpenDoc(doc.path, activeTrack.id)}
                      className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-surface-2"
                    >
                      <span className="font-mono text-[11px] text-subtle">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <FileText size={15} className="shrink-0 text-muted" />
                      <span className="min-w-0 flex-1 truncate text-sm text-ink">{doc.title}</span>
                      <ChevronRight size={15} className="shrink-0 text-subtle" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-line px-4 py-16 text-center text-sm text-muted">
              试试其他关键词
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
