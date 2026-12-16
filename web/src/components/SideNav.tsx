import { BookOpen, Home, Network, Search, Sun, Moon, ArrowUpRight } from 'lucide-react'
import type { TrackStat } from '../types/graph'
import type { AppTab } from '../stores/dashboardStore'
import { useDashboardStore } from '../stores/dashboardStore'
import { useThemeStore } from '../stores/themeStore'

const NAV: { id: AppTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: '学习首页', icon: Home },
  { id: 'library', label: '知识目录', icon: BookOpen },
  { id: 'graph', label: '知识图谱', icon: Network },
]

export function SideNav({
  tracks,
  docCount,
  onOpenDoc,
}: {
  tracks: TrackStat[]
  docCount: number
  onOpenDoc: (path: string, trackId: string) => void
}) {
  const activeTab = useDashboardStore((s) => s.activeTab)
  const setActiveTab = useDashboardStore((s) => s.setActiveTab)
  const searchQuery = useDashboardStore((s) => s.searchQuery)
  const setSearchQuery = useDashboardStore((s) => s.setSearchQuery)
  const highlightedTrackId = useDashboardStore((s) => s.highlightedTrackId)
  const setHighlightedTrack = useDashboardStore((s) => s.setHighlightedTrack)
  const theme = useThemeStore((s) => s.theme)
  const toggleTheme = useThemeStore((s) => s.toggleTheme)

  const q = searchQuery.trim().toLowerCase()
  const matchedTracks =
    q && activeTab !== 'article'
      ? tracks.filter(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.docs.some((d) => d.title.toLowerCase().includes(q)),
        )
      : tracks

  return (
    <aside className="flex h-full w-[272px] shrink-0 flex-col border-r border-line bg-surface">
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="brand-mark grid h-10 w-10 place-items-center rounded-xl font-mono text-lg font-bold">
          F
        </div>
        <div className="min-w-0">
          <div className="text-[15px] font-extrabold tracking-[0.06em]">FDE 知识库</div>
          <div className="font-mono text-[10px] tracking-[0.12em] text-muted">Learning Console</div>
        </div>
      </div>

      <div className="px-4 pb-3">
        <label className="flex h-10 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3 focus-within:border-brand/50">
          <Search size={15} className="shrink-0 text-muted" />
          <input
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              if (activeTab === 'article') setActiveTab('library')
            }}
            placeholder="搜索文档 / 主题"
            className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-subtle"
            aria-label="搜索文档"
          />
        </label>
      </div>

      <nav className="flex flex-col gap-0.5 px-3">
        {NAV.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`nav-item flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition ${
              activeTab === id || (activeTab === 'article' && id === 'library')
                ? 'nav-item-active'
                : 'text-muted hover:bg-surface-2 hover:text-ink'
            }`}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
      </nav>

      <div className="mt-4 flex items-center justify-between px-5">
        <span className="font-mono text-[10px] tracking-[0.16em] text-subtle">
          学习轨道 · {tracks.length}
        </span>
        <button
          type="button"
          onClick={() => setActiveTab('library')}
          className="text-subtle transition hover:text-brand"
          aria-label="查看全部目录"
        >
          <ArrowUpRight size={14} />
        </button>
      </div>

      <div className="mt-1 min-h-0 flex-1 overflow-y-auto px-3 py-2">
        {matchedTracks.map((track) => (
          <button
            key={track.id}
            type="button"
            onClick={() => {
              setHighlightedTrack(track.id)
              setActiveTab('library')
              if (track.docs[0]) onOpenDoc(track.docs[0].path, track.id)
            }}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] transition ${
              highlightedTrackId === track.id
                ? 'bg-brand-soft text-brand'
                : 'text-muted hover:bg-surface-2 hover:text-ink'
            }`}
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: track.color }} />
            <span className="truncate">{track.name}</span>
            <span className="ml-auto font-mono text-[10px] text-subtle">{track.docCount}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between border-t border-line px-4 py-3">
        <div className="flex items-center gap-3">
          <a
            href="https://fieldkit.luckybrother.cc"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-[11px] font-medium text-muted transition hover:text-brand"
            title="打开 FDE FieldKit 实战工具箱（新窗口）"
          >
            FieldKit 实战工具箱 <ArrowUpRight size={13} />
          </a>
          <span className="font-mono text-[10px] text-subtle">{docCount} 篇文档</span>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-muted transition hover:text-brand"
          aria-label={theme === 'light' ? '切换到深色主题' : '切换到浅色主题'}
        >
          {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
        </button>
      </div>
    </aside>
  )
}
