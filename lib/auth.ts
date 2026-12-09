'use client'

import { useEffect, useState } from 'react'
import { isConfigured, supabase } from './supabase'

export type Role = 'user' | 'admin'

type BaseSession = { state: 'loading' } | { state: 'out' } | { state: 'in'; userId: string; email: string }

/** role es null mientras se lee de la tabla profiles (sql/002_roles.sql) y no hay uno guardado. */
export type Session = { state: 'loading' } | { state: 'out' } | { state: 'in'; userId: string; email: string; role: Role | null }

/**
 * El último rol conocido de cada cuenta, guardado en este navegador: al recargar, la barra lateral
 * (y la sección Admin) se dibuja ya con él, sin esperar a la base de datos. Solo decide qué se
 * muestra; los permisos de verdad los comprueban la base de datos y el servidor, y el rol se vuelve
 * a leer de profiles en cada carga (si cambió, se corrige solo).
 */
const roleKey = (userId: string) => `cl-role:${userId}`

function cachedRole(userId: string): Role | null {
  try {
    const value = window.localStorage.getItem(roleKey(userId))
    return value === 'admin' || value === 'user' ? value : null
  } catch {
    return null
  }
}

function rememberRole(userId: string, role: Role) {
  try {
    window.localStorage.setItem(roleKey(userId), role)
  } catch {
    /* sin almacenamiento */
  }
}

const ROLE_CHECK = 'cl-role-check'

/** Pide volver a leer el rol de la base de datos (p. ej. si el servidor dice que ya no eres admin). */
export function recheckRole() {
  window.dispatchEvent(new Event(ROLE_CHECK))
}

export function useSession(): Session {
  const [base, setBase] = useState<BaseSession>({ state: 'loading' })
  const [role, setRole] = useState<Role | null>(null)

  useEffect(() => {
    if (!isConfigured) {
      setBase({ state: 'out' })
      return
    }
    const sb = supabase()
    let alive = true
    const apply = (s: { user: { id: string; email?: string } } | null) => {
      // El rol guardado entra en el mismo dibujo que la sesión, así nada aparece de golpe después.
      if (s) setRole((current) => current ?? cachedRole(s.user.id))
      setBase(s ? { state: 'in', userId: s.user.id, email: s.user.email ?? '' } : { state: 'out' })
    }
    sb.auth.getSession().then(({ data }) => {
      if (alive) apply(data.session)
    })
    // También avisa cuando el token se renueva o la sesión se cierra en otra pestaña.
    const { data: sub } = sb.auth.onAuthStateChange((_event, s) => apply(s))
    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const userId = base.state === 'in' ? base.userId : null
  useEffect(() => {
    if (!userId) {
      setRole(null)
      return
    }
    let alive = true
    const read = () =>
      supabase()
        .from('profiles')
        .select('role')
        .eq('id', userId)
        .maybeSingle()
        .then(({ data }) => {
          // Sin fila (o sin la tabla todavía) se trata como usuario normal.
          if (!alive) return
          const role: Role = data?.role === 'admin' ? 'admin' : 'user'
          setRole(role)
          rememberRole(userId, role)
        })
    void read()
    window.addEventListener(ROLE_CHECK, read)
    return () => {
      alive = false
      window.removeEventListener(ROLE_CHECK, read)
    }
  }, [userId])

  return base.state === 'in' ? { ...base, role } : base
}

/** Devuelve null si entró, o el mensaje que hay que mostrar. */
export async function signIn(email: string, password: string): Promise<string | null> {
  if (!isConfigured) return 'Sign-in isn’t available: the site is missing its Supabase settings.'
  const { error } = await supabase().auth.signInWithPassword({ email, password })
  if (!error) return null
  if (error.status === 400) return 'That email and password don’t match.'
  return 'Couldn’t sign in. Check your connection and try again.'
}

export async function signOut(): Promise<void> {
  if (!isConfigured) return
  await supabase().auth.signOut()
}
