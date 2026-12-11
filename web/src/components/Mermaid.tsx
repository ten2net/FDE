import { memo, useEffect, useId, useState } from 'react'
import mermaid from 'mermaid'
import { useThemeStore } from '../stores/themeStore'

let counter = 0

function buildConfig(theme: 'light' | 'dark') {
  const dark = theme === 'dark'
  return {
    startOnLoad: false,
    securityLevel: 'loose' as const,
    theme: 'base' as const,
    themeVariables: dark
      ? {
          background: '#151922',
          primaryColor: '#153a44',
          primaryTextColor: '#e9edf2',
          primaryBorderColor: '#4ee2c5',
          lineColor: '#8af5df',
          secondaryColor: '#1d222d',
          tertiaryColor: '#151922',
          textColor: '#e9edf2',
          mainBkg: '#153a44',
          nodeBorder: '#4ee2c5',
          edgeLabelBackground: '#151922',
          clusterBkg: '#1d222d',
          clusterBorder: '#4ee2c5',
          titleColor: '#e9edf2',
          fontFamily: 'JetBrains Mono, ui-monospace, monospace',
        }
      : {
          background: '#ffffff',
          primaryColor: '#e6f7f3',
          primaryTextColor: '#182430',
          primaryBorderColor: '#0e9c82',
          lineColor: '#007b71',
          secondaryColor: '#f1f4f6',
          tertiaryColor: '#ffffff',
          textColor: '#182430',
          mainBkg: '#e6f7f3',
          nodeBorder: '#0e9c82',
          edgeLabelBackground: '#ffffff',
          clusterBkg: '#f6f7f9',
          clusterBorder: '#0e9c82',
          titleColor: '#182430',
          fontFamily: 'JetBrains Mono, ui-monospace, monospace',
        },
    flowchart: { curve: 'basis' as const, useMaxWidth: true, htmlLabels: true },
    sequence: { useMaxWidth: true },
    gantt: { useMaxWidth: true },
  }
}

function MermaidImpl({ chart }: { chart: string }) {
  const reactId = useId().replace(/:/g, '')
  const theme = useThemeStore((s) => s.theme)
  const [error, setError] = useState(false)
  const [svg, setSvg] = useState('')

  useEffect(() => {
    let cancelled = false
    mermaid.initialize(buildConfig(theme))
    const id = `fde-mermaid-${reactId}-${counter++}`

    mermaid
      .render(id, chart)
      .then(({ svg: rendered }) => {
        if (cancelled) return
        setSvg(rendered)
        setError(false)
      })
      .catch((err) => {
        if (cancelled) return
        console.warn('[FDE] Mermaid 渲染失败', err)
        setError(true)
      })

    return () => {
      cancelled = true
    }
  }, [chart, theme, reactId])

  if (error) {
    return <pre className="mermaid-fallback">{chart}</pre>
  }

  return (
    <div
      className="mermaid-block"
      aria-label="流程图"
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  )
}

export const Mermaid = memo(MermaidImpl)
