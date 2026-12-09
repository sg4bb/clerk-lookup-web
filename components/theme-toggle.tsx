'use client'

import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/lib/theme'

/** El botón de tema del login: alterna claro y oscuro (la barra lateral tiene además "System"). */
export function ThemeToggle() {
  const { dark, setChoice } = useTheme()
  return (
    <button
      type="button"
      onClick={() => setChoice(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      className="grid size-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  )
}
