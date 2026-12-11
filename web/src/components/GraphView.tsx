import { useEffect, useRef, useState } from 'react'
import { Maximize2 } from 'lucide-react'
import type { KnowledgeGraph, TrackStat } from '../types/graph'
import { ForceGraphPanel } from './ForceGraphPanel'
import { useDashboardStore } from '../stores/dashboardStore'

export function GraphView({
  graph,
  tracks,
}: {
  graph: KnowledgeGraph
  tracks: TrackStat[]
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const highlightedTrackId = useDashboardStore((s) => s.highlightedTrackId)
  const setHighlightedTrack = useDashboardStore((s) => s.setHighlightedTrack)

  useEffect(() => {
    const el = hostRef.current
    if (!el) return
    const update = () =>
      setSize({ width: Math.floor(el.clientWidth), height: Math.floor(el.clientHeight) })
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="flex min-h-full flex-col">
      <div className="mx-auto w-full max-w-[1200px] px-4 pt-5 md:px-8 md:pt-8">
        <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">知识图谱</h1>
        <p className="mt-1.5 text-sm text-muted">
          点击节点打开文档，拖动平移、滚轮缩放。共 {graph.nodes.length} 个节点。
        </p>
      </div>

      <div
        ref={hostRef}
        className="relative mx-auto mt-4 h-[52dvh] min-h-[320px] w-full max-w-[1200px] px-4 md:h-[calc(100dvh-268px)] md:min-h-[420px] md:px-8"
      >
        <ForceGraphPanel graph={graph} width={size.width - (size.width > 768 ? 64 : 32)} height={size.height} />
        <div className="pointer-events-none absolute bottom-8 left-8 rounded-lg border border-line bg-surface/85 px-3 py-2 font-mono text-[10px] text-muted backdrop-blur">
          <Maximize2 size={12} className="mr-1 inline" /> 拖动 / 缩放探索
        </div>
      </div>

      <div className="border-t border-line px-4 py-3 md:px-8">
        <div className="mx-auto flex max-w-[1200px] items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setHighlightedTrack(null)}
            className={`shrink-0 rounded-full border px-3 py-1 text-xs transition ${
              !highlightedTrackId ? 'border-brand/40 bg-brand-soft text-brand' : 'border-line text-muted'
            }`}
          >
            全部
          </button>
          {tracks.map((track) => (
            <button
              key={track.id}
              type="button"
              onClick={() => setHighlightedTrack(track.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
                highlightedTrackId === track.id
                  ? 'border-brand/40 bg-brand-soft text-brand'
                  : 'border-line text-muted hover:text-ink'
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: track.color }} />
              {track.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
