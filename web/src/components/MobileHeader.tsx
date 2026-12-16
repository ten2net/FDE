import { ArrowLeft, ExternalLink, Moon, Search, Sun } from 'lucide-react'
import type { AppTab } from '../stores/dashboardStore'
import { useDashboardStore } from '../stores/dashboardStore'
import { useThemeStore } from '../stores/themeStore'

const TITLES: Record<AppTab, string> = {
  home: 'FDE 知识库',
  library: '知识目录',
  graph: '知识图谱',
  article: '阅读',
}

export function MobileHeader({ onSearch }: { onSearch: () => void }) {
  const activeTab = useDashboardStore((s) => s.activeTab)
  const setActiveTab = useDashboardStore((s) => s.setActiveTab)
  const closeArticle = useDashboardStore((s) => s.closeArticle)
  const theme = useThemeStore((s) => s.theme)
  const toggleTheme = useThemeStore((s) => s.toggleTheme)

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface/90 px-3 backdrop-blur-md">
      {activeTab === 'article' ? (
        <button
          type="button"
          onClick={closeArticle}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-ink"
          aria-label="返回"
        >
          <ArrowLeft size={20} />
        </button>
      ) : (
        <div className="brand-mark grid h-8 w-8 place-items-center rounded-lg font-mono text-sm font-bold">
          F
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-bold tracking-tight">{TITLES[activeTab]}</div>
        {activeTab !== 'article' ? (
          <div className="font-mono text-[9px] tracking-[0.12em] text-subtle">FORWARD DEPLOYED ENGINEER</div>
        ) : null}
      </div>
      <a
        href="https://fieldkit.luckybrother.cc"
        target="_blank"
        rel="noreferrer"
        className="flex h-10 w-10 items-center justify-center rounded-lg text-muted transition hover:text-brand"
        aria-label="打开 FieldKit 实战工具箱"
        title="FieldKit 实战工具箱"
      >
        <ExternalLink size={18} />
      </a>
      <button
        type="button"
        onClick={() => {
          if (activeTab === 'article') setActiveTab('library')
          onSearch()
        }}
        className="flex h-10 w-10 items-center justify-center rounded-lg text-muted transition hover:text-brand"
        aria-label="搜索"
      >
        <Search size={19} />
      </button>
      <button
        type="button"
        onClick={toggleTheme}
        className="flex h-10 w-10 items-center justify-center rounded-lg text-muted transition hover:text-brand"
        aria-label={theme === 'light' ? '切换到深色主题' : '切换到浅色主题'}
      >
        {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
      </button>
    </header>
  )
}
