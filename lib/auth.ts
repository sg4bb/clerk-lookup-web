'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { isConfigured, supabase } from './supabase'
import { NAME_MAX } from './team-types'

export type Role = 'user' | 'admin'

type BaseSession =
  | { state: 'loading' }
  | { state: 'out' }
  | { state: 'in'; userId: string; email: string; name: string | null; mustSetPassword: boolean }

/**
 * role es null mientras se lee de la tabla profiles (sql/002_roles.sql) y no hay uno guardado.
 * name: el nombre que la persona puso en Your account (o el admin al invitar); null si no tiene.
 * mustSetPassword: entró con una invitación y todavía no eligió su contraseña (lo marca el servidor
 * al invitar y lo apaga /api/account/password); mientras tanto el sitio lo manda a /set-password.
 */
export type Session =
  | { state: 'loading' }
  | { state: 'out' }
  | { state: 'in'; userId: string; email: string; name: string | null; mustSetPassword: boolean; role: Role | null }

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
const SESSION_CHECK = 'cl-session-check'
const ENDED_KEY = 'cl-session-ended'

/**
 * El pase que guarda el navegador sigue sirviendo un rato aunque la sesión se haya cerrado en otro
 * lado o la cuenta se haya borrado. Por eso, de vez en cuando se confirma con Supabase que siga viva;
 * si no, se cierra aquí y el login explica por qué.
 */
async function sessionStillValid(): Promise<boolean> {
  const { error } = await supabase().auth.getUser()
  if (!error) return true
  if (error.name === 'AuthSessionMissingError') return false
  // 401/403/404: sesión cerrada o cuenta borrada. Cualquier otra cosa (sin conexión, Supabase lento)
  // no saca a nadie: se vuelve a probar en la próxima ocasión.
  const status = (error as { status?: number }).status
  return !(status === 401 || status === 403 || status === 404)
}

let lastSessionCheck = 0
let checkingSession = false

async function checkSession(force: boolean) {
  if (checkingSession) return
  if (!force && (document.visibilityState !== 'visible' || Date.now() - lastSessionCheck < 60_000)) return
  checkingSession = true
  lastSessionCheck = Date.now()
  try {
    if (await sessionStillValid()) return
    try {
      window.sessionStorage.setItem(ENDED_KEY, '1')
    } catch {
      /* sin almacenamiento: el login no muestra el aviso */
    }
    // Avisa a la página (SIGNED_OUT) y esta manda al login.
    await supabase().auth.signOut({ scope: 'local' })
  } finally {
    checkingSession = false
  }
}

/** Confirma ya la sesión con Supabase (p. ej. si el servidor respondió que venció). */
export function recheckSession() {
  window.dispatchEvent(new Event(SESSION_CHECK))
}

/** Para el login: true una sola vez si se llegó porque la sesión terminó sola. */
export function takeSessionEndedNotice(): boolean {
  try {
    const ended = window.sessionStorage.getItem(ENDED_KEY) === '1'
    window.sessionStorage.removeItem(ENDED_KEY)
    return ended
  } catch {
    return false
  }
}

/** Pide volver a leer el rol de la base de datos (p. ej. si el servidor dice que ya no eres admin). */
export function recheckRole() {
  window.dispatchEvent(new Event(ROLE_CHECK))
}

function nameFrom(meta: Record<string, unknown> | undefined): string | null {
  const raw = meta?.full_name
  return typeof raw === 'string' && raw.trim() ? raw.trim().slice(0, NAME_MAX) : null
}

/*
 * La última sesión conocida en esta pestaña. Al pasar de una página a otra (Lookup → Past searches)
 * la página nueva arranca ya con ella y dibuja la barra lateral de inmediato, en vez de mostrar un
 * instante en blanco mientras vuelve a preguntarle a Supabase. En la primera carga está vacía.
 */
let lastBase: BaseSession | null = null
let lastRole: Role | null = null

export function useSession(): Session {
  const [base, setBaseState] = useState<BaseSession>(() => lastBase ?? { state: 'loading' })
  const [role, setRoleState] = useState<Role | null>(() => (lastBase?.state === 'in' ? lastRole : null))
  const setBase = (next: BaseSession) => {
    lastBase = next.state === 'loading' ? lastBase : next
    setBaseState(next)
  }
  const setRole = (next: Role | null | ((current: Role | null) => Role | null)) => {
    setRoleState((current) => {
      const value = typeof next === 'function' ? next(current) : next
      lastRole = value
      return value
    })
  }

  useEffect(() => {
    if (!isConfigured) {
      setBase({ state: 'out' })
      return
    }
    const sb = supabase()
    let alive = true
    const apply = (
      s: {
        user: { id: string; email?: string; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> }
      } | null,
    ) => {
      // El rol guardado entra en el mismo dibujo que la sesión, así nada aparece de golpe después.
      if (s) setRole((current) => current ?? cachedRole(s.user.id))
      setBase(
        s
          ? {
              state: 'in',
              userId: s.user.id,
              email: s.user.email ?? '',
              name: nameFrom(s.user.user_metadata),
              mustSetPassword: s.user.app_metadata?.must_set_password === true,
            }
          : { state: 'out' },
      )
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

  // Confirmar la sesión: al entrar (como mucho una vez por minuto entre páginas), al volver a la
  // pestaña y cuando alguien lo pide con recheckSession().
  useEffect(() => {
    if (!userId) return
    void checkSession(false)
    const onReturn = () => void checkSession(false)
    const onRequest = () => void checkSession(true)
    window.addEventListener('focus', onReturn)
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener(SESSION_CHECK, onRequest)
    return () => {
      window.removeEventListener('focus', onReturn)
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener(SESSION_CHECK, onRequest)
    }
  }, [userId])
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

/**
 * Para las páginas con sesión: sin sesión, al login; con una invitación sin terminar, a
 * /set-password. Si un enlace de correo cayó aquí (Supabase usa el Site URL cuando la dirección no
 * está permitida), lo pasa a /set-password con sus datos.
 */
export function useSignedInGate(session: Session) {
  const router = useRouter()
  const state = session.state
  const mustSetPassword = session.state === 'in' && session.mustSetPassword
  useEffect(() => {
    if (window.location.search.includes('token_hash=')) router.replace(`/set-password${window.location.search}`)
    else if (state === 'out') router.replace('/login')
    else if (mustSetPassword) router.replace('/set-password')
  }, [state, mustSetPassword, router])
  /** true cuando la página puede dibujarse. */
  return state === 'in' && !mustSetPassword
}

/** Devuelve null si entró, o el mensaje que hay que mostrar. */
export async function signIn(email: string, password: string): Promise<string | null> {
  if (!isConfigured) return 'Sign-in isn’t available: the site is missing its Supabase settings.'
  const { error } = await supabase().auth.signInWithPassword({ email, password })
  if (!error) return null
  if (error.status === 400) return 'That email and password don’t match.'
  return 'Couldn’t sign in. Check your connection and try again.'
}

/**
 * "Forgot password?": Supabase manda el correo "Reset password" con un enlace a /set-password que vale
 * 24 h. Devuelve null si se pidió, o el texto a mostrar. No dice si el correo tiene cuenta o no: así
 * nadie puede usar este formulario para averiguar quién tiene cuenta.
 */
export async function requestPasswordReset(email: string): Promise<string | null> {
  if (!isConfigured) return 'This isn’t available: the site is missing its Supabase settings.'
  const { error } = await supabase().auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/set-password`,
  })
  if (!error) return null
  const text = (error.message ?? '').toLowerCase()
  if (error.status === 429 || text.includes('rate limit') || text.includes('after')) {
    return 'You just asked for a link. Wait a minute before asking again.'
  }
  if (text.includes('invalid')) return 'That email address doesn’t look right.'
  // Cualquier otra respuesta (p. ej. una cuenta que no existe) se trata como enviada.
  if (error.status && error.status < 500) return null
  return 'Couldn’t send the email. Check your connection and try again.'
}

/** Cierra la sesión solo en este navegador; las de otros dispositivos siguen abiertas. */
export async function signOut(): Promise<void> {
  if (!isConfigured) return
  await supabase().auth.signOut({ scope: 'local' })
}
