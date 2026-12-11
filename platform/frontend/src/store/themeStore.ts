import { create } from 'zustand'

export type Theme = 'dark' | 'light'

interface ThemeState {
  theme: Theme
  toggleTheme: () => void
}

const storageKey = 'energyiq-theme'
const storedTheme = localStorage.getItem(storageKey)
const initialTheme: Theme = storedTheme === 'light' ? 'light' : 'dark'

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
}

applyTheme(initialTheme)

export const useThemeStore = create<ThemeState>((set) => ({
  theme: initialTheme,
  toggleTheme: () => set((state) => {
    const theme = state.theme === 'dark' ? 'light' : 'dark'
    localStorage.setItem(storageKey, theme)
    applyTheme(theme)
    return { theme }
  }),
}))
