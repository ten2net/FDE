import { motion } from 'motion/react'
import { ArrowRight, BookOpen, Clock, Layers, Sparkles } from 'lucide-react'
import type { TrackStat, TrackStatsPayload } from '../types/graph'
import { useDashboardStore } from '../stores/dashboardStore'
import { findTrackForDoc } from '../stores/dashboardStore'

const PATH_STEPS = [
  { step: '01', label: '角色认知', desc: '理解 FDE 是谁、创造什么价值' },
  { step: '02', label: '交付方法论', desc: 'Discover → Design → Deploy → Review' },
  { step: '03', label: 'AI 系统落地', desc: 'RAG / Agent / Eval / 生产化' },
  { step: '04', label: '面试与操练', desc: '系统设计、拆解面与行为面' },
]

export function HomeView({
  stats,
  onOpenDoc,
}: {
  stats: TrackStatsPayload
  onOpenDoc: (path: string, trackId: string | null) => void
}) {
  const setActiveTab = useDashboardStore((s) => s.setActiveTab)
  const setHighlightedTrack = useDashboardStore((s) => s.setHighlightedTrack)
  const recentDocs = useDashboardStore((s) => s.recentDocs)

  const allDocs = stats.tracks.flatMap((t) => t.docs)
  const recent = recentDocs
    .map((path) => allDocs.find((d) => d.path === path))
    .filter(Boolean)
    .slice(0, 3) as { id: string; title: string; path: string }[]

  const featured = stats.tracks.slice(0, 4)

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 md:px-8 md:py-10">
      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="hero-panel relative overflow-hidden rounded-2xl border border-line px-6 py-9 md:px-10 md:py-12"
      >
        <div className="relative z-10 max-w-2xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand-soft px-3 py-1 font-mono text-[10px] tracking-[0.14em] text-brand">
            <Sparkles size={12} /> KNOWLEDGE BASE · 持续更新
          </div>
          <h1 className="text-[28px] font-extrabold leading-[1.25] tracking-tight md:text-[40px]">
            把 AI 真正交付到业务现场
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-7 text-muted md:text-[15px]">
            从理解业务、建模拆解，到交付 AI 系统、验证结果，再到让客户持续使用——
            这是一条 FDE 的完整成长路径。选择一个轨道，开始学习。
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                const first = stats.tracks[0]?.docs[0]
                if (first) onOpenDoc(first.path, stats.tracks[0].id)
              }}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-[var(--brand-contrast)] transition hover:brightness-110"
            >
              开始学习 <ArrowRight size={16} />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-5 text-sm font-semibold text-ink transition hover:border-brand/50 hover:text-brand"
            >
              <BookOpen size={16} /> 浏览全部目录
            </button>
          </div>
        </div>
        <div className="hero-glow" aria-hidden="true" />
      </motion.section>

      <div className="mt-6 grid grid-cols-3 gap-3">
        <StatTile icon={<Layers size={16} />} value={stats.trackCount} label="学习轨道" />
        <StatTile icon={<BookOpen size={16} />} value={stats.docCount} label="篇文档" />
        <StatTile icon={<Clock size={16} />} value="4" label="周核心路径" />
      </div>

      <section className="mt-9">
        <SectionHeading title="四周核心路径" subtitle="从角色到结果，循序渐进" />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {PATH_STEPS.map((item, i) => (
            <motion.div
              key={item.step}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 * i, duration: 0.35 }}
              className="flex gap-4 rounded-xl border border-line bg-surface p-4"
            >
              <span className="font-mono text-xl font-bold text-brand/70">{item.step}</span>
              <div>
                <div className="text-sm font-bold">{item.label}</div>
                <div className="mt-1 text-xs leading-5 text-muted">{item.desc}</div>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {recent.length > 0 ? (
        <section className="mt-9">
          <SectionHeading title="继续学习" subtitle="上次读到这里" />
          <div className="mt-4 flex gap-3 overflow-x-auto pb-2">
            {recent.map((doc) => {
              const track = findTrackForDoc(stats.tracks, doc.path)
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onOpenDoc(doc.path, track?.id ?? null)}
                  className="min-w-[220px] flex-1 rounded-xl border border-line bg-surface p-4 text-left transition hover:border-brand/40"
                >
                  <div className="font-mono text-[10px] tracking-wide text-brand">
                    {track?.name ?? '文档'}
                  </div>
                  <div className="mt-1.5 line-clamp-2 text-sm font-semibold">{doc.title}</div>
                  <div className="mt-3 flex items-center gap-1 text-xs text-muted">
                    继续阅读 <ArrowRight size={12} />
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      ) : null}

      <section className="mt-9">
        <SectionHeading title="精选轨道" subtitle="从这些主题开始探索" />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {featured.map((track, i) => (
            <TrackTile
              key={track.id}
              track={track}
              index={i}
              onClick={() => {
                setHighlightedTrack(track.id)
                setActiveTab('library')
                if (track.docs[0]) onOpenDoc(track.docs[0].path, track.id)
              }}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => setActiveTab('library')}
          className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand transition hover:gap-2.5"
        >
          查看全部 {stats.trackCount} 个轨道 <ArrowRight size={15} />
        </button>
      </section>
    </div>
  )
}

function StatTile({ icon, value, label }: { icon: React.ReactNode; value: number | string; label: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-4 text-center">
      <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand">
        {icon}
      </div>
      <div className="mt-2 text-xl font-extrabold tabular-nums">{value}</div>
      <div className="text-[11px] text-muted">{label}</div>
    </div>
  )
}

function SectionHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="text-lg font-extrabold tracking-tight md:text-xl">{title}</h2>
      <span className="hidden text-xs text-subtle sm:block">{subtitle}</span>
    </div>
  )
}

function TrackTile({ track, index, onClick }: { track: TrackStat; index: number; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.05 * index, duration: 0.35 }}
      className="group flex min-h-[132px] flex-col justify-between rounded-xl border border-line bg-surface p-4 text-left transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[var(--shadow-card)]"
    >
      <div>
        <span className="h-2 w-2 rounded-full" style={{ background: track.color }} />
        <div className="mt-3 text-sm font-bold leading-snug">{track.name}</div>
      </div>
      <div className="mt-4 flex items-center justify-between text-xs text-muted">
        <span>{track.docCount} 篇文档</span>
        <ArrowRight size={14} className="transition group-hover:translate-x-0.5 group-hover:text-brand" />
      </div>
    </motion.button>
  )
}
