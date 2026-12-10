import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ChevronLeft, ChevronRight, List, X } from 'lucide-react'
import { findDocNeighbors, flattenDocs, type FlatDoc } from '../lib/docNav'
import { extractToc, type TocItem } from '../lib/markdownToc'
import { contentUrl, resolveMarkdownAsset } from '../lib/paths'
import { resolveDocLink } from '../lib/docPath'
import { useDashboardStore } from '../stores/dashboardStore'
import type { TrackStatsPayload } from '../types/graph'

export function ArticleView({
  docPath,
  stats,
  isMobile,
}: {
  docPath: string
  stats: TrackStatsPayload
  isMobile: boolean
}) {
  const openDoc = useDashboardStore((s) => s.openDoc)
  const [markdown, setMarkdown] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeHeading, setActiveHeading] = useState<string | null>(null)
  const [tocOpen, setTocOpen] = useState(false)
  const [progress, setProgress] = useState(0)
  const articleRef = useRef<HTMLElement>(null)
  const headingCounter = useRef(0)

  const flatDocs = useMemo(() => flattenDocs(stats.tracks), [stats.tracks])
  const neighbors = useMemo(() => findDocNeighbors(flatDocs, docPath), [flatDocs, docPath])

  useEffect(() => {
    let cancelled = false
    headingCounter.current = 0
    if (articleRef.current) articleRef.current.scrollTop = 0
    queueMicrotask(() => {
      if (cancelled) return
      setLoading(true)
      setError(null)
      setActiveHeading(null)
      setTocOpen(false)
      setProgress(0)
    })

    fetch(contentUrl(docPath))
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.text()
      })
      .then((text) => {
        if (!cancelled) {
          setMarkdown(text)
          setLoading(false)
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setError(err.message)
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [docPath])

  const toc = useMemo(() => extractToc(markdown), [markdown])

  const fallbackTitle = neighbors.current?.title
  const title = useMemo(() => {
    const match = markdown.match(/^#\s+(.+)$/m)
    return (
      match?.[1] ??
      fallbackTitle ??
      docPath.split('/').pop()?.replace(/\.md$/, '') ??
      '文档'
    )
  }, [markdown, docPath, fallbackTitle])

  useEffect(() => {
    const root = articleRef.current
    if (!root || toc.length === 0 || loading) return
    const headings = toc
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => Boolean(el))
    if (headings.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]?.target.id) setActiveHeading(visible[0].target.id)
      },
      { root, rootMargin: '0px 0px -70% 0px', threshold: [0, 1] },
    )
    headings.forEach((h) => observer.observe(h))
    return () => observer.disconnect()
  }, [toc, loading, docPath])

  const onScroll = () => {
    const el = articleRef.current
    if (!el) return
    const max = el.scrollHeight - el.clientHeight
    setProgress(max > 0 ? Math.min(1, el.scrollTop / max) : 0)
  }

  const goTo = (doc: FlatDoc | null) => {
    if (!doc) return
    openDoc(doc.path, doc.trackId)
  }

  const scrollToHeading = (id: string) => {
    const el = document.getElementById(id)
    if (!el || !articleRef.current) return
    articleRef.current.scrollTo({
      top: el.offsetTop - 16,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
    setActiveHeading(id)
    setTocOpen(false)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="h-0.5 w-full shrink-0 bg-line">
        <div className="h-full bg-brand transition-[width] duration-150" style={{ width: `${progress * 100}%` }} />
      </div>

      <div className="mx-auto flex w-full min-h-0 max-w-[1200px] flex-1 gap-6 px-4 py-5 md:px-8 md:py-7">
        <article
          ref={articleRef}
          onScroll={onScroll}
          className="reader min-w-0 flex-1 overflow-y-auto pb-24"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-mono text-[10px] tracking-[0.14em] text-brand">
                {neighbors.current?.trackName ?? '文档'}
                {neighbors.index >= 0 ? ` · ${neighbors.index + 1}/${flatDocs.length}` : ''}
              </div>
              {!loading && !markdown.match(/^#\s+/m) ? (
                <h1 className="mt-1 text-xl font-extrabold tracking-tight">{title}</h1>
              ) : null}
            </div>
            {!isMobile ? (
              <button
                type="button"
                onClick={() => setTocOpen((v) => !v)}
                className={`flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs transition ${
                  tocOpen ? 'border-brand/40 bg-brand-soft text-brand' : 'border-line text-muted hover:text-brand'
                }`}
              >
                <List size={14} /> 本文目录
              </button>
            ) : null}
          </div>

          {loading ? (
            <div className="font-mono text-xs text-muted">Loading markdown…</div>
          ) : error ? (
            <div className="rounded-xl border border-warn/30 bg-warn/10 p-4 text-sm text-warn">
              无法加载文档：{error}
            </div>
          ) : (
            <div className="markdown-body reader-body">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  h2: ({ children }) => {
                    const item = toc[headingCounter.current++]
                    return <h2 id={item?.id} className="scroll-mt-6">{children}</h2>
                  },
                  h3: ({ children }) => {
                    const item = toc[headingCounter.current++]
                    return <h3 id={item?.id} className="scroll-mt-6">{children}</h3>
                  },
                  a: ({ href, children }) => {
                    const path = href ? resolveDocLink(docPath, href) : null
                    if (path) {
                      const target = flatDocs.find((d) => d.path === path)
                      return (
                        <button type="button" className="text-brand underline underline-offset-2" onClick={() => openDoc(path, target?.trackId)}>
                          {children}
                        </button>
                      )
                    }
                    const externalHref = href?.startsWith('/docs/foundry/')
                      ? `https://www.palantir.com${href}`
                      : href
                    return <a href={externalHref} target="_blank" rel="noreferrer">{children}</a>
                  },
                  img: ({ src, alt }) => <img src={resolveMarkdownAsset(docPath, src ?? '')} alt={alt ?? ''} />,
                }}
              >
                {markdown}
              </ReactMarkdown>
            </div>
          )}

          <div className="mt-12 grid gap-3 border-t border-line pt-6 sm:grid-cols-2">
            <NeighborCard label="上一篇" doc={neighbors.prev} align="left" onGo={goTo} icon={<ChevronLeft size={16} />} />
            <NeighborCard label="下一篇" doc={neighbors.next} align="right" onGo={goTo} icon={<ChevronRight size={16} />} />
          </div>
        </article>

        {!isMobile && tocOpen ? (
          <motion.aside
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            className="hidden w-56 shrink-0 flex-col self-start rounded-xl border border-line bg-surface lg:flex"
          >
            <div className="border-b border-line px-4 py-3 font-mono text-[10px] tracking-[0.16em] text-subtle">
              本文目录 · TOC
            </div>
            <nav className="max-h-[calc(100vh-160px)] overflow-y-auto p-2">
              {toc.length === 0 ? (
                <p className="px-2 py-3 text-xs text-muted">暂无二级标题</p>
              ) : (
                <ul className="space-y-0.5">
                  {toc.map((item) => (
                    <TocLink key={item.id} item={item} active={activeHeading === item.id} onClick={() => scrollToHeading(item.id)} />
                  ))}
                </ul>
              )}
            </nav>
          </motion.aside>
        ) : null}
      </div>

      {isMobile ? (
        <button
          type="button"
          onClick={() => setTocOpen(true)}
          className="fixed bottom-[74px] right-4 z-30 flex h-11 items-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-[var(--brand-contrast)] shadow-lg"
          aria-label="打开目录"
        >
          <List size={16} /> 目录
        </button>
      ) : null}

      {isMobile && tocOpen ? (
        <div className="fixed inset-0 z-50 flex items-end" role="dialog" aria-label="本文目录">
          <button type="button" className="absolute inset-0 bg-black/40" onClick={() => setTocOpen(false)} aria-label="关闭目录" />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="relative max-h-[70vh] w-full rounded-t-2xl border-t border-line bg-surface pb-[calc(16px+env(safe-area-inset-bottom))]"
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <span className="text-sm font-bold">本文目录</span>
              <button type="button" onClick={() => setTocOpen(false)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted" aria-label="关闭">
                <X size={18} />
              </button>
            </div>
            <nav className="max-h-[55vh] overflow-y-auto px-3 py-2">
              {toc.length === 0 ? (
                <p className="px-2 py-6 text-center text-sm text-muted">暂无二级标题</p>
              ) : (
                <ul className="space-y-0.5">
                  {toc.map((item) => (
                    <TocLink key={item.id} item={item} active={activeHeading === item.id} onClick={() => scrollToHeading(item.id)} />
                  ))}
                </ul>
              )}
            </nav>
          </motion.div>
        </div>
      ) : null}
    </div>
  )
}

function TocLink({ item, active, onClick }: { item: TocItem; active: boolean; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={`w-full rounded-lg px-3 py-2 text-left text-[13px] leading-snug transition ${
          item.level === 3 ? 'pl-6' : ''
        } ${active ? 'bg-brand-soft font-semibold text-brand' : 'text-muted hover:bg-surface-2 hover:text-ink'}`}
      >
        <span className="line-clamp-2">{item.text}</span>
      </button>
    </li>
  )
}

function NeighborCard({
  label,
  doc,
  align,
  onGo,
  icon,
}: {
  label: string
  doc: FlatDoc | null
  align: 'left' | 'right'
  onGo: (doc: FlatDoc | null) => void
  icon: ReactNode
}) {
  if (!doc) {
    return (
      <div className={`rounded-xl border border-dashed border-line px-4 py-3 text-xs text-subtle ${align === 'right' ? 'text-right' : ''}`}>
        没有{label}
      </div>
    )
  }
  return (
    <button
      type="button"
      onClick={() => onGo(doc)}
      className={`rounded-xl border border-line bg-surface px-4 py-3 text-left transition hover:border-brand/40 ${
        align === 'right' ? 'sm:text-right' : ''
      }`}
    >
      <div className={`mb-1 flex items-center gap-1 font-mono text-[10px] tracking-[0.12em] text-subtle ${align === 'right' ? 'sm:justify-end' : ''}`}>
        {align === 'left' ? icon : null}
        {label}
        {align === 'right' ? icon : null}
      </div>
      <div className="text-sm font-semibold text-ink">{doc.title}</div>
      <div className="mt-0.5 text-[11px] text-muted">{doc.trackName}</div>
    </button>
  )
}
