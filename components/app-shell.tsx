'use client'

import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion'
import {
  ArrowUp,
  ChevronsUpDown,
  History as HistoryIcon,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Brand, BrandMark } from '@/components/brand'
import { signOut, type Role } from '@/lib/auth'
import { useTheme, type ThemeChoice } from '@/lib/theme'
import { cn } from '@/lib/utils'

/**
 * El marco de las páginas con sesión: barra lateral fija en escritorio (plegable a solo íconos) y, en
 * pantallas angostas, una franja arriba con ☰ que abre la misma barra como cajón.
 *
 * Workspace: Lookup y Past searches (/history). Admin: Team, solo para admins. Your account está en
 * el menú de la tarjeta de abajo.
 */

type Item = { href: string; label: string; icon: LucideIcon; match: (path: string) => boolean }

const WORKSPACE: Item[] = [
  { href: '/', label: 'Lookup', icon: Search, match: (p) => p === '/' },
  { href: '/history', label: 'Past searches', icon: HistoryIcon, match: (p) => p === '/history' },
]

const ADMIN: Item[] = [{ href: '/team', label: 'Team', icon: Users, match: (p) => p === '/team' }]

const COLLAPSED_KEY = 'cl-sidebar'
const EASE = [0.2, 0.8, 0.2, 1] as const

/** Lo escucha Lookup: tocar "Lookup" o el logo estando ya ahí cierra la búsqueda abierta. */
export const LOOKUP_RESET = 'cl-lookup-reset'

function resetLookupIfHere(event: React.MouseEvent, path: string) {
  if (path !== '/') return
  event.preventDefault()
  window.dispatchEvent(new Event(LOOKUP_RESET))
}

export type ShellUser = { email: string; role: Role | null; name?: string | null }

/** El nombre que se muestra: el de Your account o, si no hay, lo que va antes de la @. */
const shownName = (user: ShellUser) => user.name || user.email.split('@')[0]

function initials(user: ShellUser) {
  const words = (user.name ?? '').split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[words.length - 1][0]).toUpperCase()
  const base = (words[0] ?? user.email.split('@')[0]).replace(/[^a-z]/gi, '')
  return (base.slice(0, 2) || '?').toUpperCase()
}

function Avatar({ user, className }: { user: ShellUser; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center rounded-full bg-primary text-[0.72rem] font-semibold text-primary-foreground',
        className,
      )}
    >
      {initials(user)}
    </span>
  )
}

const THEMES: { value: ThemeChoice; label: string; icon: LucideIcon }[] = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
]

function ThemePicker() {
  const { choice, setChoice } = useTheme()
  const id = useId()
  return (
    <div role="radiogroup" aria-label="Theme" className="flex rounded-lg border border-input p-[3px]">
      {THEMES.map(({ value, label, icon: Icon }) => {
        const on = choice === value
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setChoice(value)}
            className={cn(
              'relative flex h-8 flex-1 items-center justify-center gap-1 rounded-md px-2 text-xs transition-colors',
              on ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {on && (
              <motion.span
                layoutId={`theme-${id}`}
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                className="absolute inset-0 rounded-md bg-foreground/[0.06] dark:bg-foreground/[0.08]"
              />
            )}
            <Icon className="relative size-3 shrink-0" aria-hidden="true" />
            <span className="relative">{label}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Texto de la barra que se desvanece al plegarla (sigue ahí para los lectores de pantalla). */
function Fade({ hidden, className, children }: { hidden: boolean; className?: string; children: React.ReactNode }) {
  return (
    <motion.span
      initial={false}
      animate={{ opacity: hidden ? 0 : 1 }}
      transition={{ duration: 0.16, delay: hidden ? 0 : 0.08 }}
      className={cn('relative truncate whitespace-nowrap', className)}
    >
      {children}
    </motion.span>
  )
}

/**
 * El rol se lee de la tabla profiles después de la sesión: mientras llega, una barrita que late ocupa
 * su lugar (mismo alto, así la tarjeta no salta) y luego el rol aparece con un fundido.
 */
function RoleLine({ role }: { role: Role | null }) {
  const reduce = useReducedMotion()
  // Alto y tamaños fijados aquí (no con clases nuevas): la línea ocupa siempre 1rem, también mientras carga.
  const cell = { gridArea: '1 / 1', alignSelf: 'center' } as const
  return (
    <span style={{ display: 'grid', height: '1rem' }}>
      <AnimatePresence initial={false} mode="wait">
        {role === null ? (
          <motion.span
            key="loading"
            aria-label="Loading role"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.15 }}
            style={cell}
          >
            <span
              style={{
                display: 'block',
                width: '3rem',
                height: '0.625rem',
                background: 'color-mix(in srgb, var(--muted-foreground) 25%, transparent)',
              }}
              className="rounded-full motion-safe:animate-pulse"
            />
          </motion.span>
        ) : (
          <motion.span
            key="role"
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0 : 0.25, ease: EASE }}
            style={{ ...cell, lineHeight: '1rem' }}
            className="truncate text-xs text-muted-foreground"
          >
            {role === 'admin' ? 'Admin' : 'User'}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )
}

/**
 * Tu tarjeta al pie de la barra: abre Your account, el tema y "Sign out".
 * El menú se dibuja fuera de la barra (portal) para que no lo recorte: con la barra plegada se abre a
 * la derecha de tu inicial; desplegada, hacia arriba y del ancho de la tarjeta.
 */
function AccountCard({ user, collapsed }: { user: ShellUser; collapsed: boolean }) {
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [pos, setPos] = useState<{ left: number; bottom: number; width: number } | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const menuId = useId()

  useEffect(() => setMounted(true), [])
  useEffect(() => setOpen(false), [collapsed])

  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const r = button.current?.getBoundingClientRect()
      if (!r) return
      setPos(
        collapsed
          ? { left: r.right + 10, bottom: window.innerHeight - r.bottom, width: 256 }
          : { left: r.left, bottom: window.innerHeight - r.top + 8, width: r.width },
      )
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open, collapsed])

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === 'Escape') setOpen(false)
        return
      }
      const target = event.target as Node
      if (!button.current?.contains(target) && !menu.current?.contains(target)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  const name = shownName(user)
  const from = collapsed ? { opacity: 0, x: -6, scale: 0.97 } : { opacity: 0, y: 6, scale: 0.97 }
  return (
    <>
      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                ref={menu}
                id={menuId}
                initial={from}
                animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                exit={{ ...from, transition: { duration: 0.12 } }}
                transition={{ duration: 0.18, ease: EASE }}
                style={{
                  position: 'fixed',
                  left: pos.left,
                  bottom: pos.bottom,
                  width: pos.width,
                  transformOrigin: collapsed ? 'bottom left' : 'bottom center',
                }}
                className="z-[60] rounded-xl border border-input bg-card p-2 shadow-[0_24px_60px_-18px_rgba(8,10,28,0.6)]"
              >
                <div className="border-b px-2 pt-1 pb-2.5">
                  <p className="truncate text-sm font-medium">{user.email}</p>
                  <RoleLine role={user.role} />
                </div>
                <div className="border-b py-1">
                  <Link
                    href="/account"
                    onClick={() => setOpen(false)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted"
                  >
                    <UserRound className="size-4 text-muted-foreground" aria-hidden="true" />
                    Your account
                  </Link>
                </div>
                <div className="border-b px-1 py-2.5">
                  <p className="mb-1.5 px-1 text-xs text-muted-foreground">Theme</p>
                  <ThemePicker />
                </div>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted"
                >
                  <LogOut className="size-4 text-muted-foreground" aria-hidden="true" />
                  Sign out
                </button>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title={collapsed ? user.email : undefined}
        className={cn(
          'flex w-full items-center gap-2.5 overflow-hidden rounded-xl border p-2 text-left transition-colors hover:bg-muted/70',
          open && 'bg-muted/70',
          collapsed && 'border-transparent',
        )}
      >
        <Avatar user={user} className="size-8" />
        <span className="min-w-0 flex-1">
          <Fade hidden={collapsed} className="block text-sm font-medium">
            {name}
          </Fade>
          <Fade hidden={collapsed} className="block">
            <RoleLine role={user.role} />
          </Fade>
        </span>
        <motion.span initial={false} animate={{ opacity: collapsed ? 0 : 1 }} transition={{ duration: 0.16 }}>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </motion.span>
      </button>
    </>
  )
}

/**
 * Botón para volver arriba: aparece cuando ya se bajó bastante (listas largas, sobre todo en el
 * teléfono) y sube con un desplazamiento suave.
 */
function BackToTop() {
  const reduce = useReducedMotion()
  const [show, setShow] = useState(false)
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > Math.max(640, window.innerHeight * 1.2))
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return (
    <AnimatePresence>
      {show && (
        <motion.button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })}
          aria-label="Back to top"
          title="Back to top"
          initial={{ opacity: 0, y: 12, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.9 }}
          transition={{ duration: reduce ? 0 : 0.25, ease: EASE }}
          style={{ right: '1rem', bottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
          className="fixed z-40 grid size-11 place-items-center rounded-full border border-input bg-card text-foreground shadow-[0_14px_34px_-14px_rgba(8,10,28,0.7)] transition-colors hover:bg-muted"
        >
          <ArrowUp className="size-5" aria-hidden="true" />
        </motion.button>
      )}
    </AnimatePresence>
  )
}

/*
 * Los íconos quedan siempre a la misma distancia del borde izquierdo (centro a 36 px), así que al
 * plegar la barra no se mueven: solo se achica por la derecha y los textos se desvanecen.
 */
function NavLink({
  item,
  active,
  collapsed,
  onNavigate,
}: {
  item: Item
  active: boolean
  collapsed: boolean
  onNavigate?: () => void
}) {
  const Icon = item.icon
  const path = usePathname()
  return (
    <Link
      href={item.href}
      onClick={(event) => {
        if (item.href === '/') resetLookupIfHere(event, path)
        onNavigate?.()
      }}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? item.label : undefined}
      className={cn(
        'relative flex h-10 items-center gap-3 overflow-hidden rounded-lg px-[15px] text-[0.95rem] transition-colors',
        active ? 'font-medium text-foreground' : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
      )}
    >
      {active && (
        <motion.span
          layoutId="nav-active"
          transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          className="absolute inset-0 rounded-lg bg-primary/10 shadow-[inset_2px_0_0_var(--primary)]"
        />
      )}
      <Icon className="relative size-[1.125rem] shrink-0" aria-hidden="true" />
      <Fade hidden={collapsed}>{item.label}</Fade>
    </Link>
  )
}

function SidebarBody({
  user,
  collapsed,
  onNavigate,
  onToggle,
  onClose,
}: {
  user: ShellUser
  collapsed: boolean
  onNavigate?: () => void
  onToggle?: () => void
  onClose?: () => void
}) {
  const path = usePathname()
  return (
    <div className="flex h-full flex-col gap-1 p-3">
      <div className="mb-5 flex h-11 items-center justify-between pr-1 pl-[10px]">
        <Link
          href="/"
          onClick={(event) => {
            resetLookupIfHere(event, path)
            onNavigate?.()
          }}
          aria-label="Clerk Lookup home"
          className="flex items-center gap-2.5"
        >
          <BrandMark className="size-7 shrink-0" />
          <Fade hidden={collapsed} className="font-display text-[1.35rem] leading-none font-medium tracking-tight">
            Clerk Lookup
          </Fade>
        </Link>
        {/* Sin ✕ a la vista (se cierra tocando fuera o deslizando a la izquierda). Para teclado y
            lectores de pantalla queda este botón: solo se ve cuando recibe el foco. */}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            data-drawer-close
            className="sr-only rounded-md border border-input bg-card text-xs text-muted-foreground focus-visible:not-sr-only focus-visible:px-2.5 focus-visible:py-1.5"
          >
            Close menu
          </button>
        )}
      </div>
      <nav aria-label="Main" className="flex flex-col gap-1">
        {WORKSPACE.map((item) => (
          <NavLink key={item.label} item={item} active={item.match(path)} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
        {/* Solo para admins; aparece cuando llega el rol, sin empujar nada de lo de arriba. */}
        <AnimatePresence initial={false}>
          {user.role === 'admin' && (
            <motion.div
              key="admin"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: EASE }}
              className="flex flex-col gap-1"
            >
              <div className="relative mt-4 mb-1 flex h-5 items-center px-[15px]">
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute inset-x-[15px] top-1/2 h-px bg-border transition-opacity duration-300',
                    collapsed ? 'opacity-100' : 'opacity-0',
                  )}
                />
                <Fade hidden={collapsed} className="text-xs text-muted-foreground">
                  Admin
                </Fade>
              </div>
              {ADMIN.map((item) => (
                <NavLink key={item.label} item={item} active={item.match(path)} collapsed={collapsed} onNavigate={onNavigate} />
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      <div className="mt-auto flex flex-col gap-2">
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : undefined}
            className="flex h-9 items-center gap-3 overflow-hidden rounded-lg px-[16px] text-sm text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="size-4 shrink-0" aria-hidden="true" />
            )}
            <Fade hidden={collapsed}>Collapse</Fade>
          </button>
        )}
        <AccountCard user={user} collapsed={collapsed} />
      </div>
    </div>
  )
}

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const reduce = useReducedMotion()
  // Se lee antes del primer dibujo: si la dejaste plegada, aparece plegada, sin animarse desde abierta.
  // (El marco solo se dibuja en el navegador, cuando ya hay sesión, así que localStorage está disponible.)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(COLLAPSED_KEY) === '1'
    } catch {
      return false
    }
  })
  const [drawer, setDrawer] = useState(false)
  const panel = useRef<HTMLElement>(null)
  // Cuánto se arrastró el panel (en px, 0 o negativo). Va aparte de la posición del panel, que al
  // entrar y salir se anima en porcentaje: así el fondo siempre recibe un número.
  const dragged = useMotionValue(0)
  const shade = useTransform(dragged, [-288, 0], [0, 1])
  const path = usePathname()

  function toggle() {
    setCollapsed((value) => {
      try {
        window.localStorage.setItem(COLLAPSED_KEY, value ? '0' : '1')
      } catch {
        /* sin almacenamiento */
      }
      return !value
    })
  }

  // El cajón se cierra al cambiar de página y con Escape; mientras está abierto, la página no se desplaza.
  useEffect(() => setDrawer(false), [path])
  // Cada vez que se abre, el fondo arranca entero.
  useEffect(() => {
    if (drawer) dragged.set(0)
  }, [drawer, dragged])
  useEffect(() => {
    if (!drawer) return
    // El foco entra al panel (al botón de cerrar, que no se ve si se abrió con el dedo o el mouse).
    const t = window.setTimeout(() => panel.current?.querySelector<HTMLElement>('[data-drawer-close]')?.focus(), 50)
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setDrawer(false)
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.clearTimeout(t)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [drawer])

  return (
    <div className="flex min-h-dvh">
      {/* Escritorio: barra fija, plegable. */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 72 : 248 }}
        transition={{ duration: reduce ? 0 : 0.28, ease: EASE }}
        className="sticky top-0 hidden h-dvh shrink-0 overflow-hidden border-r bg-card lg:block"
      >
        <SidebarBody user={user} collapsed={collapsed} onToggle={toggle} />
      </motion.aside>

      <div className="relative flex min-w-0 flex-1 flex-col">
        <div aria-hidden="true" className="ruled pointer-events-none absolute inset-x-0 top-0 h-[26rem]" />

        {/* Teléfono y tablet: franja con ☰, logo y tu inicial. */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setDrawer(true)}
            aria-label="Open menu"
            aria-expanded={drawer}
            className="grid size-10 place-items-center rounded-md text-foreground transition-colors hover:bg-muted"
          >
            <Menu className="size-5" />
          </button>
          <Link href="/" onClick={(event) => resetLookupIfHere(event, path)} aria-label="Clerk Lookup home">
            <Brand />
          </Link>
          <button type="button" onClick={() => setDrawer(true)} aria-label="Open account menu" className="ml-auto">
            <Avatar user={user} className="size-8" />
          </button>
        </header>

        <div className="relative flex flex-1 flex-col">{children}</div>
        <BackToTop />
      </div>

      <AnimatePresence>
        {drawer && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.2 }}
              onClick={() => setDrawer(false)}
              className="absolute inset-0"
            >
              {/* El fondo se aclara a medida que el panel se arrastra hacia afuera. */}
              <motion.div style={{ opacity: shade }} className="absolute inset-0 bg-[rgba(8,10,28,0.5)] backdrop-blur-[2px]" />
            </motion.div>
            <motion.aside
              ref={panel}
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 38 }}
              // Deslizar hacia la izquierda lo cierra; si se suelta antes, vuelve a su lugar.
              drag={reduce ? false : 'x'}
              dragDirectionLock
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={{ left: 1, right: 0 }}
              dragMomentum={false}
              onDragStart={() => dragged.set(0)}
              onDrag={(_, info) => dragged.set(Math.min(0, info.offset.x))}
              onDragEnd={(_, info) => {
                const width = panel.current?.offsetWidth ?? 288
                if (info.offset.x < -width * 0.35 || info.velocity.x < -500) setDrawer(false)
                else animate(dragged, 0, { type: 'spring', stiffness: 380, damping: 38 })
              }}
              style={{ touchAction: 'pan-y' }}
              className="absolute inset-y-0 left-0 w-[min(18rem,85vw)] border-r bg-card shadow-[0_24px_60px_-18px_rgba(8,10,28,0.6)]"
            >
              <SidebarBody
                user={user}
                collapsed={false}
                onNavigate={() => setDrawer(false)}
                onClose={() => setDrawer(false)}
              />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
