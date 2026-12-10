'use client'

import { useSyncExternalStore } from 'react'

/** "system" sigue al sistema operativo (y cambia con él); "light" y "dark" quedan fijos. */
export type ThemeChoice = 'system' | 'light' | 'dark'

const KEY = 'cl-theme'

// Por si el navegador no deja guardar: el tema elegido vale igual mientras dure la visita.
let memory: ThemeChoice = 'system'

function stored(): ThemeChoice {
  try {
    const value = window.localStorage.getItem(KEY)
    return value === 'light' || value === 'dark' ? value : 'system'
  } catch {
    return memory
  }
}

function systemDark() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function apply(choice: ThemeChoice) {
  const dark = choice === 'dark' || (choice === 'system' && systemDark())
  document.documentElement.classList.toggle('dark', dark)
}

/*
 * Un solo estado del tema para toda la página: el selector del menú de la cuenta, el de Your account
 * y el botón del login leen y cambian el mismo, así que al tocar uno los demás se mueven a la vez.
 * También se entera si el sistema pasa de claro a oscuro (con "System") o si otra pestaña lo cambia.
 */
const listeners = new Set<() => void>()
let watching = false

function notify() {
  for (const listener of listeners) listener()
}

function watch() {
  if (watching) return
  watching = true
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (stored() !== 'system') return
    apply('system')
    notify()
  })
  window.addEventListener('storage', (event) => {
    if (event.key !== KEY && event.key !== null) return
    apply(stored())
    notify()
  })
}

function subscribe(listener: () => void) {
  watch()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// La foto del estado es un texto ("light:0", "system:1"...), así React sabe cuándo cambió.
const snapshot = () => `${stored()}:${document.documentElement.classList.contains('dark') ? 1 : 0}`
// Mientras se hidrata lo que vino del servidor se usa "system"; lo que se monta después (el menú al
// abrirlo, Your account) arranca ya con el tema guardado y no se desliza desde "System".
const serverSnapshot = () => 'system:0'

function setChoice(next: ThemeChoice) {
  memory = next
  try {
    if (next === 'system') window.localStorage.removeItem(KEY)
    else window.localStorage.setItem(KEY, next)
  } catch {
    /* el tema vale solo para esta visita */
  }
  apply(next)
  notify()
}

/** El tema elegido, compartido por todos los selectores de la página. */
export function useTheme(): { choice: ThemeChoice; dark: boolean; setChoice: (choice: ThemeChoice) => void } {
  const [choice, dark] = useSyncExternalStore(subscribe, snapshot, serverSnapshot).split(':')
  return { choice: choice as ThemeChoice, dark: dark === '1', setChoice }
}
