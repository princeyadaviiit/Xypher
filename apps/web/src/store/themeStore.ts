import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type Theme = 'light' | 'dark' | 'system'

interface ThemeState {
  theme: Theme
  effectiveTheme: 'light' | 'dark'
  setTheme: (theme: Theme) => void
  initTheme: () => void
}

const getSystemTheme = (): 'light' | 'dark' => {
  if (typeof window === 'undefined') return 'dark'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const getEffectiveTheme = (theme: Theme): 'light' | 'dark' => {
  return theme === 'system' ? getSystemTheme() : theme
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      effectiveTheme: 'dark',
      
      setTheme: (theme) => {
        const effectiveTheme = getEffectiveTheme(theme)
        set({ theme, effectiveTheme })
        document.documentElement.setAttribute('data-theme', effectiveTheme)
      },
      
      initTheme: () => {
        const { theme } = get()
        const effectiveTheme = getEffectiveTheme(theme)
        set({ effectiveTheme })
        document.documentElement.setAttribute('data-theme', effectiveTheme)
        
        // Listen for system theme changes
        if (theme === 'system') {
          const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
          const handler = (e: MediaQueryListEvent) => {
            const newEffectiveTheme = e.matches ? 'dark' : 'light'
            set({ effectiveTheme: newEffectiveTheme })
            document.documentElement.setAttribute('data-theme', newEffectiveTheme)
          }
          mediaQuery.addEventListener('change', handler)
        }
      },
    }),
    {
      name: 'cipherchat-theme',
    }
  )
)
