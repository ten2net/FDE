import graph from './data/knowledge-graph.json'
import stats from './data/track-stats.json'
import { AppShell } from './components/AppShell'
import type { KnowledgeGraph, TrackStatsPayload } from './types/graph'

function App() {
  return (
    <AppShell
      graph={graph as KnowledgeGraph}
      stats={stats as TrackStatsPayload}
    />
  )
}

export default App
