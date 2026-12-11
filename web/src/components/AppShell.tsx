import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Search, X } from 'lucide-react'
import type { KnowledgeGraph, TrackStatsPayload } from '../types/graph'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { findTrackForDoc, useDashboardStore, type AppTab } from '../stores/dashboardStore'
import { normalizeDocPath, resolveDocPath } from '../lib/paths'
import { SideNav } from './SideNav'
import { MobileHeader } from './MobileHeader'
import { BottomNav } from './BottomNav'
import { HomeView } from './HomeView'
import { LibraryView } from './LibraryView'
import { GraphView } from './GraphView'
import { ArticleView } from './ArticleView'

export function AppShell({
  graph,
  stats,
}: {
  graph: KnowledgeGraph
  stats: TrackStatsPayload
}) {
  const isMobile = !useMediaQuery('(min-width: 1024px)')
  const activeTab = useDashboardStore((s) => s.activeTab)
  const selectedDocPath = useDashboardStore((s) => s.selectedDocPath)
  const openDoc = useDashboardStore((s) => s.openDoc)
  const searchQuery = useDashboardStore((s) => s.searchQuery)
  const setSearchQuery = useDashboardStore((s) => s.setSearchQuery)
  const setActiveTab = useDashboardStore((s) => s.setActiveTab)

  const [searchOpen, setSearchOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const initializedRef = useRef(false)

  const knownPaths = useMemo(
    () => stats.tracks.flatMap((track) => track.docs.map((doc) => doc.path)),
    [stats.tracks],
  )

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const requestedTab = params.get('tab')
    if (requestedTab === 'graph' || requestedTab === 'library' || requestedTab === 'home') {
      setActiveTab(requestedTab as AppTab)
    }
    const fromQuery = resolveDocPath(params.get('doc'), knownPaths)
    if (fromQuery) {
      const track = findTrackForDoc(stats.tracks, fromQuery)
      openDoc(fromQuery, track?.id ?? null)
      return
    }
    const hashPath = normalizeDocPath(window.location.hash)
    if (hashPath?.startsWith('docs/')) {
      const track = findTrackForDoc(stats.tracks, hashPath)
      openDoc(hashPath, track?.id ?? null)
    }
  }, [openDoc, knownPaths, stats.tracks, setActiveTab])

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus()
  }, [searchOpen])

  useEffect(() => {
    if (!initializedRef.current) {
      initializedRef.current = true
      return
    }
    const url = new URL(window.location.href)
    // 文章深链用 ?doc= 表示，不要额外写入 tab，避免污染 URL。
    if (activeTab === 'article' || url.searchParams.has('doc')) return
    if (url.searchParams.get('tab') === activeTab) return
    url.searchParams.set('tab', activeTab)
    window.history.replaceState({}, '', url.toString())
  }, [activeTab])

  const handleOpenDoc = (path: string, trackId: string | null) => openDoc(path, trackId)

  const view = (() => {
    if (activeTab === 'article' && selectedDocPath) {
      return <ArticleView docPath={selectedDocPath} stats={stats} isMobile={isMobile} />
    }
    if (activeTab === 'graph') {
      return <GraphView graph={graph} tracks={stats.tracks} />
    }
    if (activeTab === 'library') {
      return <LibraryView stats={stats} onOpenDoc={handleOpenDoc} />
    }
    return <HomeView stats={stats} onOpenDoc={handleOpenDoc} />
  })()

  return (
    <div className="flex h-dvh min-h-0 flex-col bg-canvas text-ink">
      {isMobile ? (
        <>
          <MobileHeader onSearch={() => setSearchOpen(true)} />
          <main className="min-h-0 flex-1 overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab + (selectedDocPath ?? '')}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="h-full overflow-y-auto overflow-x-hidden overscroll-contain pb-[58px]"
              >
                {view}
              </motion.div>
            </AnimatePresence>
          </main>
          <BottomNav />

          <AnimatePresence>
            {searchOpen ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex flex-col bg-surface"
              >
                <div className="flex h-14 items-center gap-2 border-b border-line px-3">
                  <label className="flex h-10 flex-1 items-center gap-2 rounded-xl border border-line bg-surface-2 px-3">
                    <Search size={16} className="text-muted" />
                    <input
                      ref={searchRef}
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value)
                        setActiveTab('library')
                      }}
                      placeholder="搜索标题或路径…"
                      className="w-full bg-transparent text-sm outline-none placeholder:text-subtle"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setSearchOpen(false)}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-muted"
                    aria-label="关闭搜索"
                  >
                    <X size={20} />
                  </button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                  <LibraryView stats={stats} onOpenDoc={(path, trackId) => {
                    handleOpenDoc(path, trackId)
                    setSearchOpen(false)
                  }} />
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </>
      ) : (
        <div className="flex min-h-0 flex-1">
          <SideNav
            tracks={stats.tracks}
            docCount={stats.docCount}
            onOpenDoc={handleOpenDoc}
          />
          <main className="min-w-0 flex-1 overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab + (selectedDocPath ?? '')}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="h-full overflow-y-auto"
              >
                {view}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      )}
    </div>
  )
}
