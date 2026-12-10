import { create } from 'zustand'

export type Theme = 'light' | 'dark'

const STORAGE_KEY = 'fde-dashboard-theme'

function readInitialTheme(): Theme {
  try {
    const fromQuery = new URLSearchParams(window.location.search).get('theme')
    if (fromQuery === 'dark' || fromQuery === 'light') return fromQuery
    return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
}

// 在模块加载时（React 渲染前）应用，避免主题闪烁。
const initialTheme = readInitialTheme()
applyTheme(initialTheme)

interface ThemeState {
  theme: Theme
  toggleTheme: () => void
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: initialTheme,
  toggleTheme: () => {
    const next: Theme = get().theme === 'light' ? 'dark' : 'light'
    applyTheme(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // localStorage 不可用时仅影响持久化，不影响切换
    }
    set({ theme: next })
  },
}))
