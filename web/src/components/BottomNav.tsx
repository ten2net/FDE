import { BookOpen, Home, Network, Bookmark } from 'lucide-react'
import type { AppTab } from '../stores/dashboardStore'
import { useDashboardStore } from '../stores/dashboardStore'

const TABS: { id: AppTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: '首页', icon: Home },
  { id: 'library', label: '目录', icon: BookOpen },
  { id: 'graph', label: '图谱', icon: Network },
  { id: 'article', label: '阅读', icon: Bookmark },
]

export function BottomNav() {
  const activeTab = useDashboardStore((s) => s.activeTab)
  const setActiveTab = useDashboardStore((s) => s.setActiveTab)
  const selectedDocPath = useDashboardStore((s) => s.selectedDocPath)

  return (
    <nav className="bottom-nav fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface/95 backdrop-blur-md">
      {TABS.map(({ id, label, icon: Icon }) => {
        const disabled = id === 'article' && !selectedDocPath
        const active = activeTab === id
        return (
          <button
            key={id}
            type="button"
            disabled={disabled}
            onClick={() => setActiveTab(id)}
            className={`relative flex min-h-[58px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
              active ? 'text-brand' : 'text-muted'
            } ${disabled ? 'opacity-35' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            {active ? <span className="absolute top-0 h-0.5 w-8 rounded-full bg-brand" /> : null}
            <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
            {label}
          </button>
        )
      })}
    </nav>
  )
}
