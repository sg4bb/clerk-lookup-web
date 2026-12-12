'use client'

import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion'
import {
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  KeyRound,
  Loader2,
  Mail,
  MailX,
  RotateCw,
  Search,
  SearchX,
  Send,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { recheckRole, type Role } from '@/lib/auth'
import { changeRole, deleteMember, inviteMember, loadTeam, resendInvite, sendReset, TeamError } from '@/lib/team'
import type { MemberStatus, TeamMember } from '@/lib/team-types'
import { cn } from '@/lib/utils'
import { DeleteDialog, displayName } from './delete-dialog'
import { InviteDialog } from './invite-dialog'
import { ResetDialog } from './reset-dialog'
import { LockedRole, RoleMenu } from './role-menu'

const EASE = [0.2, 0.8, 0.2, 1] as const

type Filter = 'all' | 'admins' | 'users' | 'invited'
const FILTERS: { value: Filter; label: string; test: (m: TeamMember) => boolean }[] = [
  { value: 'all', label: 'All', test: () => true },
  { value: 'admins', label: 'Admins', test: (m) => m.role === 'admin' },
  { value: 'users', label: 'Users', test: (m) => m.role === 'user' },
  { value: 'invited', label: 'Invited', test: (m) => m.status === 'invited' || m.status === 'invite_expired' },
]

/** Cuántas personas por página. */
const PAGE_SIZE = 8

/** Minúsculas y sin acentos: "Lucía" se encuentra escribiendo "lucia". */
function fold(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

/** La búsqueda mira el nombre y el correo. */
function matches(member: TeamMember, query: string) {
  if (!query) return true
  return fold(`${member.name ?? ''} ${member.email}`).includes(query)
}

/** Botones de página: todos si son pocas; si no, la primera, la última y las vecinas de la actual. */
function pageItems(page: number, pages: number): (number | 'gap')[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const near = [page - 1, page, page + 1].filter((n) => n > 1 && n < pages)
  const items: (number | 'gap')[] = [1]
  if (near[0] > 2) items.push('gap')
  items.push(...near)
  if (near[near.length - 1] < pages - 1) items.push('gap')
  items.push(pages)
  return items
}

// ---------------------------------------------------------------------------------------------
// Piezas pequeñas

const AVATAR_TONES = ['#2f3cc0', '#b3362e', '#1a7355', '#a5670a', '#6b4fb3', '#4b5470', '#0f6f8a']

function tone(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return AVATAR_TONES[h % AVATAR_TONES.length]
}

function initialsOf(member: TeamMember) {
  const words = (member.name ?? '').split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[words.length - 1][0]).toUpperCase()
  const base = (words[0] ?? member.email.split('@')[0]).replace(/[^a-z]/gi, '')
  return (base.slice(0, 2) || '?').toUpperCase()
}

function MemberAvatar({ member, size = 34 }: { member: TeamMember; size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, background: tone(member.id), fontSize: size * 0.36 }}
      className="grid shrink-0 place-items-center rounded-full font-semibold text-white"
    >
      {initialsOf(member)}
    </span>
  )
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Today · 14:52", "Dec 7 · 22:10", "Mar 3, 2025" o "Never". */
function lastSeen(iso: string | null) {
  if (!iso) return 'Never'
  const d = new Date(iso)
  const now = new Date()
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
  if (d.toDateString() === now.toDateString()) return `Today · ${time}`
  if (d.getFullYear() === now.getFullYear()) return `${MONTHS[d.getMonth()]} ${d.getDate()} · ${time}`
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
}

function timeLeft(iso: string | null) {
  if (!iso) return ''
  const minutes = Math.max(0, Math.round((Date.parse(iso) - Date.now()) / 60_000))
  if (minutes < 60) return `${Math.max(1, minutes)} min left`
  return `${Math.round(minutes / 60)} h left`
}

const STATUS: Record<MemberStatus, { label: string; icon: typeof Mail; className: string }> = {
  active: { label: 'Active', icon: CircleCheck, className: 'border-seal/40 text-seal' },
  invited: { label: 'Invite pending', icon: Mail, className: 'border-primary/40 text-primary' },
  invite_expired: { label: 'Invite expired', icon: MailX, className: 'border-destructive/40 text-destructive' },
  reset_sent: {
    label: 'Reset link sent',
    icon: KeyRound,
    className: 'border-[#a5670a]/45 text-[#94600c] dark:border-[#e3b75f]/40 dark:text-[#e3b75f]',
  },
}

function StatusChip({ member }: { member: TeamMember }) {
  const s = STATUS[member.status]
  const Icon = s.icon
  const left = member.status === 'invited' || member.status === 'reset_sent' ? timeLeft(member.linkExpiresAt) : ''
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-xs whitespace-nowrap',
        s.className,
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {s.label}
      {left && <span className="text-muted-foreground">· {left}</span>}
    </span>
  )
}

const iconButton =
  'grid size-8 place-items-center rounded-lg border border-input transition-colors disabled:cursor-not-allowed disabled:text-muted-foreground disabled:opacity-40 disabled:hover:border-input disabled:hover:bg-transparent'

/** Invitación sin usar: volver a mandarla. Cuenta activa: mandar un enlace para cambiar la contraseña. */
function LinkButton({
  member,
  me,
  busy,
  onResend,
  onReset,
}: {
  member: TeamMember
  me: boolean
  busy: boolean
  onResend: () => void
  onReset: () => void
}) {
  const invited = member.status === 'invited' || member.status === 'invite_expired'
  const label = me
    ? 'Change your own password from your account'
    : invited
      ? `Resend the invite to ${displayName(member)}`
      : `Send ${displayName(member)} a reset link`
  const Icon = busy ? Loader2 : invited ? Send : KeyRound
  return (
    <button
      type="button"
      onClick={invited ? onResend : onReset}
      disabled={me || busy}
      aria-label={label}
      title={me ? label : invited ? 'Resend invite' : 'Send reset link'}
      className={cn(iconButton, 'text-muted-foreground hover:bg-muted hover:text-foreground', busy && 'disabled:opacity-100')}
    >
      <Icon className={cn('size-4', busy && 'animate-spin')} aria-hidden="true" />
    </button>
  )
}

function DeleteButton({ member, me, onDelete }: { member: TeamMember; me: boolean; onDelete: () => void }) {
  return (
    <button
      type="button"
      onClick={onDelete}
      disabled={me}
      aria-label={me ? 'You can’t delete your own account' : `Delete ${displayName(member)}`}
      title={me ? 'You can’t delete your own account' : 'Delete user'}
      className={cn(iconButton, 'text-destructive hover:border-destructive/50 hover:bg-destructive/10')}
    >
      <Trash2 className="size-4" aria-hidden="true" />
    </button>
  )
}

function Who({ member, me }: { member: TeamMember; me: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <MemberAvatar member={member} />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">
          {displayName(member)}
          {me && <span className="font-normal text-muted-foreground"> (you)</span>}
        </p>
        <p className="truncate text-xs text-muted-foreground">{member.email}</p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
// Movimiento: todo lo de la lista usa la misma curva y duraciones algo largas, para que filtrar,
// cargar o borrar se lea como un solo movimiento y no como saltos.

const MOVE = { duration: 0.5, ease: EASE }
const FADE_IN = { duration: 0.4, ease: EASE }
const FADE_OUT = { duration: 0.22, ease: EASE }

/** Anima el alto de su contenido cuando cambia (filtrar, cargar, borrar), en vez de saltar. */
function AutoHeight({ children, className }: { children: React.ReactNode; className?: string }) {
  const reduce = useReducedMotion()
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | 'auto'>('auto')
  useLayoutEffect(() => {
    const el = inner.current
    if (!el) return
    const measure = () => setHeight(el.offsetHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return (
    <motion.div
      initial={false}
      animate={{ height }}
      transition={reduce ? { duration: 0 } : MOVE}
      style={{ overflow: 'hidden' }}
      className={className}
    >
      <div ref={inner} className="relative">
        {children}
      </div>
    </motion.div>
  )
}

// La última lista vista queda en esta pestaña: al volver a Team se muestra al instante y se
// actualiza por detrás. Se borra al cerrar la pestaña.
const CACHE_KEY = 'cl-team'

function cachedTeam(): { me: string; members: TeamMember[] } | null {
  try {
    const raw = window.sessionStorage.getItem(CACHE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function saveTeam(me: string, members: TeamMember[]) {
  try {
    window.sessionStorage.setItem(CACHE_KEY, JSON.stringify({ me, members }))
  } catch {
    /* sin almacenamiento */
  }
}

const COLS = 'grid grid-cols-[minmax(0,2.3fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)_4.5rem] items-center gap-4 px-4'

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; me: string; members: TeamMember[] }

export function TeamView() {
  const reduce = useReducedMotion()
  const [load, setLoad] = useState<Load>(() => {
    const cached = typeof window !== 'undefined' ? cachedTeam() : null
    return cached ? { state: 'ready', ...cached } : { state: 'loading' }
  })
  const [filter, setFilter] = useState<Filter>('all')
  const [typed, setTyped] = useState('')
  const [page, setPage] = useState(1)
  const [jumpTo, setJumpTo] = useState<string | null>(null)
  const listTop = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<TeamMember | null>(null)
  const [toReset, setToReset] = useState<TeamMember | null>(null)
  const [inviting, setInviting] = useState(false)
  const [sending, setSending] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ id: number; text: string; bad?: boolean } | null>(null)

  const say = useCallback((text: string, bad = false) => setNotice({ id: Date.now(), text, bad }), [])

  const [refreshing, setRefreshing] = useState(false)
  // Vueltas del ícono de refresh: gira de vuelta en vuelta y siempre se detiene derecho.
  const [turns, setTurns] = useState(0)
  const refreshingRef = useRef(false)
  refreshingRef.current = refreshing
  const lastFetch = useRef(0)
  const request = useRef(0)
  const busyRef = useRef<string | null>(null)
  busyRef.current = busy

  /**
   * first: primera carga (con esqueleto si no hay lista guardada).
   * manual: botón de refresh (gira y avisa al terminar).
   * quiet: por detrás, al volver a la pestaña o tras un rechazo del servidor (sin avisos si sale bien).
   */
  const fetchTeam = useCallback(
    async (mode: 'first' | 'manual' | 'quiet') => {
      const id = ++request.current
      lastFetch.current = Date.now()
      const hasList = mode !== 'first' || cachedTeam() !== null
      if (!hasList) setLoad({ state: 'loading' })
      if (mode === 'manual') {
        setRefreshing(true)
        setTurns((t) => t + 1)
      }
      const started = Date.now()
      try {
        const data = await loadTeam()
        if (id !== request.current) return
        setLoad({ state: 'ready', me: data.me, members: data.members })
        if (mode === 'manual') say('The list is up to date.')
      } catch (error) {
        if (id !== request.current) return
        if (error instanceof TeamError && error.status === 403) recheckRole()
        if (!hasList) setLoad({ state: 'error', message: (error as Error).message })
        else if (mode !== 'quiet') say((error as Error).message, true)
      } finally {
        // El ícono da al menos una vuelta, aunque la respuesta sea instantánea.
        if (mode === 'manual') window.setTimeout(() => setRefreshing(false), Math.max(0, 700 - (Date.now() - started)))
      }
    },
    [say],
  )

  useEffect(() => {
    void fetchTeam('first')
  }, [fetchTeam])

  // Al volver a esta pestaña o ventana, la lista se pone al día (como mucho una vez cada 30 s, y no a
  // mitad de un cambio de rol).
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible' || busyRef.current) return
      if (Date.now() - lastFetch.current < 30_000) return
      void fetchTeam('quiet')
    }
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [fetchTeam])

  /**
   * Otro admin pudo haber cambiado algo mientras tanto. Si el servidor rechaza una acción, la lista
   * se corrige sola: la cuenta que ya no existe desaparece y, si tú ya no eres admin, la página lo nota.
   */
  function afterRejection(error: unknown, member: TeamMember) {
    if (!(error instanceof TeamError)) return
    if (error.status === 404) {
      setLoad((current) =>
        current.state === 'ready' ? { ...current, members: current.members.filter((m) => m.id !== member.id) } : current,
      )
    }
    if (error.status === 403) recheckRole()
    if (error.status === 404 || error.status === 409) void fetchTeam('quiet')
  }

  useEffect(() => {
    if (load.state === 'ready') saveTeam(load.me, load.members)
  }, [load])

  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(() => setNotice(null), 4200)
    return () => window.clearTimeout(t)
  }, [notice])

  const members = load.state === 'ready' ? load.members : []
  const me = load.state === 'ready' ? load.me : ''
  const query = fold(typed.trim())
  const found = useMemo(() => members.filter((m) => matches(m, query)), [members, query])
  // Los números de cada filtro cuentan solo lo que coincide con la búsqueda.
  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((f) => [f.value, found.filter(f.test).length])) as Record<Filter, number>,
    [found],
  )
  const adminsTotal = useMemo(() => members.filter((m) => m.role === 'admin').length, [members])
  const shown = found.filter(FILTERS.find((f) => f.value === filter)!.test)
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  // Si la página quedó vacía (por ejemplo, al borrar a la última persona de la última página), se ve la anterior.
  const current = Math.min(page, pages)
  const visible = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
  const from = shown.length ? (current - 1) * PAGE_SIZE + 1 : 0
  const to = (current - 1) * PAGE_SIZE + visible.length

  function chooseFilter(value: Filter) {
    setFilter(value)
    setPage(1)
  }

  function search(text: string) {
    setTyped(text)
    setPage(1)
  }

  function goTo(next: number) {
    setPage(next)
    // En el teléfono los botones quedan abajo: se sube al principio de la lista para leer la página nueva.
    const top = listTop.current?.getBoundingClientRect().top ?? 0
    if (top < 0) listTop.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }

  // Tras invitar a alguien, se muestra la página donde quedó.
  useEffect(() => {
    if (!jumpTo) return
    const index = shown.findIndex((m) => m.id === jumpTo)
    if (index >= 0) setPage(Math.floor(index / PAGE_SIZE) + 1)
    setJumpTo(null)
  }, [jumpTo, shown])

  function patch(id: string, change: Partial<TeamMember>) {
    setLoad((current) =>
      current.state === 'ready'
        ? { ...current, members: current.members.map((m) => (m.id === id ? { ...m, ...change } : m)) }
        : current,
    )
  }

  async function onRole(member: TeamMember, role: Role) {
    const before = member.role
    setBusy(member.id)
    patch(member.id, { role })
    try {
      await changeRole(member.id, role)
      say(`${displayName(member)} is now ${role === 'admin' ? 'an Admin' : 'a User'}.`)
    } catch (error) {
      patch(member.id, { role: before })
      say((error as Error).message, true)
      afterRejection(error, member)
    } finally {
      setBusy(null)
    }
  }

  /** Pone en la lista la versión que devolvió el servidor (o la agrega si es nueva). */
  function upsertMember(member: TeamMember) {
    setLoad((current) => {
      if (current.state !== 'ready') return current
      const exists = current.members.some((m) => m.id === member.id)
      return {
        ...current,
        members: exists
          ? current.members.map((m) => (m.id === member.id ? member : m))
          : [...current.members, member],
      }
    })
  }

  async function onInvite(email: string, name: string, role: Role): Promise<string | null> {
    try {
      const { member } = await inviteMember(email, name, role)
      setInviting(false)
      upsertMember(member)
      // Que se vea la fila nueva aunque hubiera otro filtro o una búsqueda puestos.
      setFilter((current) => (FILTERS.find((f) => f.value === current)!.test(member) ? current : 'all'))
      if (!matches(member, query)) setTyped('')
      setJumpTo(member.id)
      say(`Invite sent to ${member.email}.`)
      return null
    } catch (error) {
      if (error instanceof TeamError && error.status === 403) {
        setInviting(false)
        recheckRole()
      }
      return (error as Error).message
    }
  }

  async function onResend(member: TeamMember) {
    setSending(member.id)
    try {
      const { member: updated } = await resendInvite(member.id)
      upsertMember(updated)
      say(`Invite sent again to ${member.email}.`)
    } catch (error) {
      say((error as Error).message, true)
      afterRejection(error, member)
    } finally {
      setSending(null)
    }
  }

  async function onConfirmReset(member: TeamMember): Promise<string | null> {
    try {
      const { member: updated } = await sendReset(member.id)
      setToReset(null)
      upsertMember(updated)
      say(`Reset link sent to ${member.email}.`)
      return null
    } catch (error) {
      if (error instanceof TeamError && (error.status === 404 || error.status === 403)) {
        setToReset(null)
        say(error.status === 404 ? `${displayName(member)} was deleted.` : error.message, error.status === 403)
        afterRejection(error, member)
        return null
      }
      return (error as Error).message
    }
  }

  async function onConfirmDelete(member: TeamMember, purge: boolean): Promise<string | null> {
    try {
      await deleteMember(member.id, purge)
    } catch (error) {
      // Si ya no existe (otro admin la borró) o ya no eres admin, no tiene sentido seguir en el cuadro.
      if (error instanceof TeamError && (error.status === 404 || error.status === 403)) {
        setToDelete(null)
        say(error.status === 404 ? `${displayName(member)} was already deleted.` : error.message, error.status === 403)
        afterRejection(error, member)
        return null
      }
      return (error as Error).message
    }
    setToDelete(null)
    setLoad((current) =>
      current.state === 'ready' ? { ...current, members: current.members.filter((m) => m.id !== member.id) } : current,
    )
    say(purge ? `Deleted ${displayName(member)} and their searches.` : `Deleted ${displayName(member)}.`)
    return null
  }

  const ready = load.state === 'ready'
  const admins = adminsTotal
  const rowMotion = (i: number) => ({
    layout: reduce ? false : ('position' as const),
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0, transition: { ...FADE_IN, delay: reduce ? 0 : 0.06 + Math.min(i, 8) * 0.04 } },
    exit: { opacity: 0, transition: FADE_OUT },
    transition: MOVE,
  })

  /** Junto a "Invite expired": el atajo para mandarla de nuevo. */
  function resendLink(m: TeamMember) {
    if (m.status !== 'invite_expired') return null
    return (
      <button
        type="button"
        onClick={() => void onResend(m)}
        disabled={sending === m.id}
        className="text-xs font-medium whitespace-nowrap text-primary underline-offset-2 hover:underline disabled:opacity-60"
      >
        {sending === m.id ? 'Sending…' : 'Resend'}
      </button>
    )
  }

  function actions(m: TeamMember, mine: boolean) {
    return (
      <>
        <LinkButton
          member={m}
          me={mine}
          busy={sending === m.id}
          onResend={() => void onResend(m)}
          onReset={() => setToReset(m)}
        />
        <DeleteButton member={m} me={mine} onDelete={() => setToDelete(m)} />
      </>
    )
  }

  function roleCell(m: TeamMember, mine: boolean) {
    return mine ? (
      <LockedRole role={m.role} />
    ) : (
      <RoleMenu role={m.role} name={displayName(m)} busy={busy === m.id} onChange={(role) => void onRole(m, role)} />
    )
  }

  return (
    <main className="relative mx-auto w-full max-w-5xl flex-1 px-5 pb-20">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduce ? 0 : 0.55, ease: EASE }}
        className="flex flex-col gap-5 pt-12 sm:flex-row sm:items-end sm:justify-between sm:pt-16"
      >
        <div>
          <h1 className="font-display text-[2.6rem] leading-[1.04] font-medium tracking-tight sm:text-[3.2rem]">Team</h1>
          <p className="mt-3 max-w-[60ch] text-[1.02rem] leading-relaxed text-muted-foreground">
            Everyone who can sign in. Only admins see this page, and nobody can change or delete their own account here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setInviting(true)}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 self-start rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow-[0_10px_24px_-14px_rgba(47,60,192,0.9)] transition-colors hover:bg-primary/90 sm:self-auto"
        >
          <UserPlus className="size-4" aria-hidden="true" />
          Invite someone
        </button>
      </motion.div>

      {/* Buscador, filtros y refresh. Escritorio y tablet: todo en una fila. Teléfono: el buscador y el
          refresh arriba, y los filtros debajo, en una sola fila. */}
      <LayoutGroup id="team-filters">
        <div ref={listTop} className="mt-8 mb-4 flex scroll-mt-6 flex-wrap items-center gap-3">
          <div className="relative order-1 min-w-0 flex-1 md:w-64 md:flex-none">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={typed}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && typed) {
                  e.preventDefault()
                  search('')
                }
              }}
              placeholder="Search by name or email"
              aria-label="Search the team by name or email"
              disabled={!ready}
              style={{ paddingLeft: '2.25rem', paddingRight: '2.25rem' }}
              className="h-9 w-full rounded-full border border-input bg-card text-sm outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary focus:ring-3 focus:ring-primary/20 disabled:opacity-60 [&::-webkit-search-cancel-button]:hidden"
            />
            <AnimatePresence initial={false}>
              {typed && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ duration: 0.15 }}
                  onClick={() => search('')}
                  aria-label="Clear the search"
                  className="absolute top-1/2 right-1.5 grid size-6 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </motion.button>
              )}
            </AnimatePresence>
          </div>
          <div role="tablist" aria-label="Show" className="order-3 flex w-full flex-wrap gap-1.5 md:order-2 md:w-auto md:flex-1">
            {FILTERS.map((f) => {
              const on = filter === f.value
              return (
                <button
                  key={f.value}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => chooseFilter(f.value)}
                  className={cn(
                    'relative inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors duration-300',
                    on ? 'border-primary/50 text-foreground' : 'border-border text-muted-foreground hover:text-foreground',
                  )}
                >
                  {on && (
                    <motion.span
                      layoutId="team-filter"
                      transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-primary/10"
                    />
                  )}
                  <span className="relative">{f.label}</span>
                  <span className="relative grid text-xs text-muted-foreground tabular-nums">
                    <AnimatePresence initial={false} mode="popLayout">
                      <motion.span
                        key={ready ? counts[f.value] : '–'}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        style={{ gridArea: '1 / 1' }}
                      >
                        {ready ? counts[f.value] : '–'}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                </button>
              )
            })}
          </div>
          <button
            type="button"
            onClick={() => void fetchTeam('manual')}
            disabled={refreshing || !ready}
            aria-label="Refresh the list"
            title="Refresh the list"
            className="order-2 grid size-8 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition-colors hover:text-foreground disabled:cursor-default disabled:hover:text-muted-foreground md:order-3"
          >
            <motion.span
              initial={false}
              animate={{ rotate: turns * 360 }}
              transition={{ duration: reduce ? 0 : 0.7, ease: 'linear' }}
              onAnimationComplete={() => {
                if (refreshingRef.current) setTurns((t) => t + 1)
              }}
              className="grid place-items-center"
            >
              <RotateCw className="size-3.5" aria-hidden="true" />
            </motion.span>
          </button>
        </div>
      </LayoutGroup>

      {load.state === 'error' ? (
        <div className="rounded-2xl border bg-card px-5 py-8 text-center">
          <p className="text-[0.95rem]">{load.message}</p>
          <button
            type="button"
            onClick={() => void fetchTeam('first')}
            className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg border border-input px-3.5 text-sm font-medium transition-colors hover:bg-muted"
          >
            <RotateCw className="size-4" aria-hidden="true" />
            Try again
          </button>
        </div>
      ) : (
        <>
          {/* Escritorio y tablet */}
          <div
            role="table"
            aria-label="Team"
            className="hidden overflow-hidden rounded-2xl border bg-card shadow-[0_18px_50px_-30px_rgba(8,10,28,0.45)] md:block"
          >
            <div role="row" className={cn(COLS, 'border-b py-3 text-xs text-muted-foreground')}>
              <span role="columnheader">User</span>
              <span role="columnheader">Role</span>
              <span role="columnheader">Status</span>
              <span role="columnheader" className="whitespace-nowrap">
                Last sign-in
              </span>
              <span role="columnheader">
                <span className="sr-only">Actions</span>
              </span>
            </div>
            <AutoHeight>
              <AnimatePresence initial={false} mode="wait">
                {!ready ? (
                  <motion.div key="skeleton" exit={{ opacity: 0, transition: FADE_OUT }} role="rowgroup">
                    <SkeletonRows />
                  </motion.div>
                ) : (
                  <motion.div key="rows" role="rowgroup" className="relative">
                    <AnimatePresence initial={!reduce} mode="popLayout">
                      {visible.map((m, i) => {
                        const mine = m.id === me
                        return (
                          <motion.div
                            key={m.id}
                            role="row"
                            {...rowMotion(i)}
                            className={cn(COLS, 'w-full border-b bg-card py-3', mine && 'bg-[color-mix(in_srgb,var(--primary)_5%,var(--card))]')}
                          >
                            <span role="cell" className="min-w-0">
                              <Who member={m} me={mine} />
                            </span>
                            <span role="cell">{roleCell(m, mine)}</span>
                            <span role="cell" className="flex min-w-0 items-center gap-2">
                              <StatusChip member={m} />
                              {resendLink(m)}
                            </span>
                            <span role="cell" className="text-sm whitespace-nowrap text-muted-foreground">
                              {lastSeen(m.lastSignInAt)}
                            </span>
                            <span role="cell" className="flex justify-end gap-2">
                              {actions(m, mine)}
                            </span>
                          </motion.div>
                        )
                      })}
                      {shown.length === 0 && (
                        <motion.div
                          key="empty"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1, transition: { ...FADE_IN, delay: 0.1 } }}
                          exit={{ opacity: 0, transition: FADE_OUT }}
                          className="border-b"
                        >
                          <Empty filter={filter} query={typed.trim()} onClear={() => search('')} />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}
              </AnimatePresence>
            </AutoHeight>
            {/* El borde de la última fila lo pone este pie, así no hay línea doble. */}
            <div className="-mt-px flex min-h-12 items-center justify-between gap-4 border-t bg-card px-4 py-2 text-xs text-muted-foreground">
              <AnimatePresence initial={false}>
                {ready && (
                  <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={FADE_IN}>
                    {admins} {admins === 1 ? 'admin' : 'admins'}. At least one admin must remain.
                  </motion.span>
                )}
              </AnimatePresence>
              {ready && <Pager page={current} pages={pages} from={from} to={to} total={shown.length} onPage={goTo} />}
            </div>
          </div>

          {/* Teléfono: una tarjeta por persona */}
          <div className="md:hidden">
            <AutoHeight>
              <AnimatePresence initial={false} mode="wait">
                {!ready ? (
                  <motion.div key="skeleton" exit={{ opacity: 0, transition: FADE_OUT }} className="space-y-2.5">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="h-[7.5rem] rounded-2xl border bg-card motion-safe:animate-pulse" />
                    ))}
                  </motion.div>
                ) : (
                  <motion.div key="cards" className="relative flex flex-col gap-2.5 pb-px">
                    <AnimatePresence initial={!reduce} mode="popLayout">
                      {visible.map((m, i) => {
                        const mine = m.id === me
                        return (
                          <motion.div
                            key={m.id}
                            {...rowMotion(i)}
                            className={cn(
                              'w-full rounded-2xl border bg-card p-3.5',
                              mine && 'bg-[color-mix(in_srgb,var(--primary)_5%,var(--card))]',
                            )}
                          >
                            <div className="flex items-start gap-3">
                              <div className="min-w-0 flex-1">
                                <Who member={m} me={mine} />
                              </div>
                              <span className="flex shrink-0 gap-2">{actions(m, mine)}</span>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {roleCell(m, mine)}
                              <StatusChip member={m} />
                              {resendLink(m)}
                            </div>
                            <p className="mt-2.5 text-xs text-muted-foreground">Last sign-in: {lastSeen(m.lastSignInAt)}</p>
                          </motion.div>
                        )
                      })}
                      {shown.length === 0 && (
                        <motion.div
                          key="empty"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1, transition: { ...FADE_IN, delay: 0.1 } }}
                          exit={{ opacity: 0, transition: FADE_OUT }}
                          className="w-full rounded-2xl border bg-card"
                        >
                          <Empty filter={filter} query={typed.trim()} onClear={() => search('')} />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}
              </AnimatePresence>
            </AutoHeight>
            {ready && pages > 1 && (
              <PagerCompact page={current} pages={pages} from={from} to={to} total={shown.length} onPage={goTo} />
            )}
            {ready && (
              <p className="px-1 pt-3.5 text-xs text-muted-foreground">
                {admins} {admins === 1 ? 'admin' : 'admins'}. At least one admin must remain.
              </p>
            )}
          </div>
        </>
      )}

      <DeleteDialog member={toDelete} onClose={() => setToDelete(null)} onConfirm={onConfirmDelete} />
      <ResetDialog member={toReset} onClose={() => setToReset(null)} onConfirm={onConfirmReset} />
      <InviteDialog open={inviting} onClose={() => setInviting(false)} onInvite={onInvite} />

      {/* Aviso breve tras cada cambio */}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-[65] flex justify-center px-4">
        <AnimatePresence>
          {notice && (
            <motion.p
              key={notice.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: reduce ? 0 : 0.25, ease: EASE }}
              className={cn(
                'pointer-events-auto rounded-xl border bg-card px-4 py-2.5 text-sm shadow-[0_18px_50px_-20px_rgba(8,10,28,0.6)]',
                notice.bad ? 'border-destructive/50 text-destructive' : 'border-input',
              )}
            >
              {notice.text}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </main>
  )
}

function SkeletonRows() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <div key={i} className={cn(COLS, 'border-b py-3')}>
          <div className="flex items-center gap-3">
            <span className="size-[34px] shrink-0 rounded-full bg-muted motion-safe:animate-pulse" />
            <span className="min-w-0 space-y-1.5">
              <span className="block h-3 w-28 max-w-full rounded-full bg-muted motion-safe:animate-pulse" />
              <span className="block h-2.5 w-40 max-w-full rounded-full bg-muted/70 motion-safe:animate-pulse" />
            </span>
          </div>
          <span className="block h-8 w-20 rounded-lg bg-muted motion-safe:animate-pulse" />
          <span className="block h-6 w-20 rounded-full bg-muted motion-safe:animate-pulse" />
          <span className="block h-3 w-24 rounded-full bg-muted motion-safe:animate-pulse" />
          <span className="flex justify-end gap-2">
            <span className="block size-8 rounded-lg bg-muted motion-safe:animate-pulse" />
            <span className="block size-8 rounded-lg bg-muted motion-safe:animate-pulse" />
          </span>
        </div>
      ))}
    </>
  )
}

function Empty({ filter, query, onClear }: { filter: Filter; query: string; onClear: () => void }) {
  if (query) {
    const where = filter === 'all' ? '' : ` in ${FILTERS.find((f) => f.value === filter)!.label}`
    return (
      <div className="flex flex-col items-center px-6 py-9 text-center">
        <span className="grid size-10 place-items-center rounded-full bg-primary/10 text-primary">
          <SearchX className="size-[18px]" aria-hidden="true" />
        </span>
        <p className="mt-3 max-w-full truncate text-sm font-medium">
          Nobody matches “{query}”{where}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">Try part of the name or the email.</p>
        <button
          type="button"
          onClick={onClear}
          className="mt-4 inline-flex h-8 items-center rounded-lg border border-input px-3 text-sm font-medium transition-colors hover:bg-muted"
        >
          Clear the search
        </button>
      </div>
    )
  }
  const text =
    filter === 'invited'
      ? 'No pending invites.'
      : filter === 'admins'
        ? 'No admins in this list.'
        : filter === 'users'
          ? 'No users with the User role yet.'
          : 'No accounts yet.'
  return <p className="px-4 py-8 text-center text-sm text-muted-foreground">{text}</p>
}

type PagerProps = { page: number; pages: number; from: number; to: number; total: number; onPage: (page: number) => void }

const pageButton =
  'relative grid h-8 min-w-8 place-items-center rounded-lg px-2 text-sm tabular-nums transition-colors disabled:cursor-default'

/** Escritorio y tablet: "9–16 of 23" y los botones de página. */
function Pager({ page, pages, from, to, total, onPage }: PagerProps) {
  const reduce = useReducedMotion()
  if (pages <= 1) return null
  return (
    <nav aria-label="Pages" className="flex items-center gap-3">
      <span className="whitespace-nowrap tabular-nums">
        {from}–{to} of {total}
      </span>
      <LayoutGroup id="team-pages">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onPage(page - 1)}
            disabled={page === 1}
            aria-label="Previous page"
            className={cn(pageButton, 'text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-35 disabled:hover:bg-transparent')}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          {pageItems(page, pages).map((item, i) =>
            item === 'gap' ? (
              <span key={`gap-${i}`} className="w-6 text-center" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => onPage(item)}
                disabled={item === page}
                aria-label={`Page ${item}`}
                aria-current={item === page ? 'page' : undefined}
                className={cn(pageButton, item === page ? 'text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
              >
                {item === page && (
                  <motion.span
                    layoutId="team-page"
                    transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 34 }}
                    className="absolute inset-0 rounded-lg border border-primary/50 bg-primary/10"
                  />
                )}
                <span className="relative">{item}</span>
              </button>
            ),
          )}
          <button
            type="button"
            onClick={() => onPage(page + 1)}
            disabled={page === pages}
            aria-label="Next page"
            className={cn(pageButton, 'text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-35 disabled:hover:bg-transparent')}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </LayoutGroup>
    </nav>
  )
}

/** Teléfono: anterior / siguiente grandes, con la página en el medio. */
function PagerCompact({ page, pages, from, to, total, onPage }: PagerProps) {
  const side =
    'inline-flex h-10 items-center gap-1 rounded-xl border border-input bg-card px-3 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-40 disabled:hover:bg-card'
  return (
    <nav aria-label="Pages" className="mt-3 flex items-center justify-between gap-2">
      <button type="button" onClick={() => onPage(page - 1)} disabled={page === 1} className={side}>
        <ChevronLeft className="size-4" aria-hidden="true" />
        Previous
      </button>
      <span className="text-center text-xs leading-tight text-muted-foreground tabular-nums">
        Page {page} of {pages}
        <span className="block">
          {from}–{to} of {total}
        </span>
      </span>
      <button type="button" onClick={() => onPage(page + 1)} disabled={page === pages} className={side}>
        Next
        <ChevronRight className="size-4" aria-hidden="true" />
      </button>
    </nav>
  )
}
