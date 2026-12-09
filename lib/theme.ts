'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

/** "system" sigue al sistema operativo (y cambia con él); "light" y "dark" quedan fijos. */
export type ThemeChoice = 'system' | 'light' | 'dark'

const KEY = 'cl-theme'

function stored(): ThemeChoice {
  try {
    const value = window.localStorage.getItem(KEY)
    return value === 'light' || value === 'dark' ? value : 'system'
  } catch {
    return 'system'
  }
}

const noSubscribe = () => () => {}

/** false mientras React hidrata lo que vino del servidor; true en lo que se monta después (p. ej. el menú al abrirlo). */
function useHydrated() {
  return useSyncExternalStore(noSubscribe, () => true, () => false)
}

function systemDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function apply(choice: ThemeChoice) {
  const dark = choice === 'dark' || (choice === 'system' && systemDark())
  document.documentElement.classList.toggle('dark', dark)
}

/** El tema elegido, para el selector de la barra lateral y el botón del login. */
export function useTheme(): { choice: ThemeChoice; dark: boolean; setChoice: (choice: ThemeChoice) => void } {
  // Si el componente se monta ya en el navegador, arranca con el tema guardado: así el selector
  // se dibuja directamente en su opción y no se desliza desde "System".
  const hydrated = useHydrated()
  const [choice, setChoiceState] = useState<ThemeChoice>(() => (hydrated ? stored() : 'system'))
  const [dark, setDark] = useState(() => hydrated && document.documentElement.classList.contains('dark'))

  useEffect(() => {
    setChoiceState(stored())
    setDark(document.documentElement.classList.contains('dark'))
  }, [])

  // Con "system", si el sistema cambia de claro a oscuro, la web cambia con él.
  useEffect(() => {
    if (choice !== 'system') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const follow = () => {
      apply('system')
      setDark(media.matches)
    }
    media.addEventListener('change', follow)
    return () => media.removeEventListener('change', follow)
  }, [choice])

  const setChoice = useCallback((next: ThemeChoice) => {
    setChoiceState(next)
    apply(next)
    setDark(document.documentElement.classList.contains('dark'))
    try {
      if (next === 'system') window.localStorage.removeItem(KEY)
      else window.localStorage.setItem(KEY, next)
    } catch {
      /* el tema vale solo para esta visita */
    }
  }, [])

  return { choice, dark, setChoice }
}
