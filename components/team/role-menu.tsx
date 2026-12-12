'use client'

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, ChevronDown, Loader2, Lock, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Role } from '@/lib/auth'
import { cn } from '@/lib/utils'

const ROLES: { value: Role; label: string; hint: string; icon: LucideIcon }[] = [
  { value: 'user', label: 'User', hint: 'Searches and their results', icon: UserRound },
  { value: 'admin', label: 'Admin', hint: 'Also manages the team', icon: ShieldCheck },
]

export const roleLabel = (role: Role) => (role === 'admin' ? 'Admin' : 'User')

/** Tu propio rol: fijo, con candado. */
export function LockedRole({ role }: { role: Role }) {
  return (
    <span
      title="You can’t change your own role"
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-input px-2.5 text-[0.8rem] whitespace-nowrap text-muted-foreground"
    >
      <Lock className="size-3" aria-hidden="true" />
      {roleLabel(role)} · you
    </span>
  )
}

/**
 * El rol de otra persona: botón con el rol actual que abre un menú con las dos opciones explicadas.
 * El menú se dibuja fuera de la tabla (portal) para que la tarjeta no lo recorte.
 */
export function RoleMenu({
  role,
  name,
  busy,
  onChange,
}: {
  role: Role
  name: string
  busy: boolean
  onChange: (role: Role) => void
}) {
  const reduce = useReducedMotion()
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!open || !button.current) return
    const place = () => {
      const r = button.current!.getBoundingClientRect()
      const width = 248
      const left = Math.min(r.left, window.innerWidth - width - 12)
      // Abajo si cabe; si no, pegado encima del botón.
      const fitsBelow = r.bottom + 6 + 140 <= window.innerHeight
      setPos(
        fitsBelow
          ? { left: Math.max(12, left), top: r.bottom + 6 }
          : { left: Math.max(12, left), bottom: window.innerHeight - r.top + 6 },
      )
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (!menu.current?.contains(target) && !button.current?.contains(target)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    // El foco entra a la opción marcada, para elegir con el teclado.
    requestAnimationFrame(() => menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus())
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function pick(next: Role) {
    setOpen(false)
    button.current?.focus()
    if (next !== role) onChange(next)
  }

  function onMenuKey(event: React.KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])]
    const at = items.indexOf(document.activeElement as HTMLButtonElement)
    items[(at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus()
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        disabled={busy}
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Role of ${name}: ${roleLabel(role)}`}
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded-lg border border-input bg-background/60 px-2.5 text-[0.8rem] font-medium transition-colors hover:bg-muted disabled:cursor-wait',
          open && 'bg-muted',
        )}
      >
        <span className="relative grid">
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={role}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: reduce ? 0 : 0.2 }}
              style={{ gridArea: '1 / 1' }}
            >
              {roleLabel(role)}
            </motion.span>
          </AnimatePresence>
        </span>
        {busy ? (
          <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-hidden="true" />
        ) : (
          <ChevronDown
            className={cn('size-3.5 text-muted-foreground transition-transform duration-200', open && 'rotate-180')}
            aria-hidden="true"
          />
        )}
      </button>
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                ref={menu}
                role="menu"
                aria-label={`Role of ${name}`}
                onKeyDown={onMenuKey}
                initial={{ opacity: 0, y: pos.top === undefined ? 4 : -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: pos.top === undefined ? 4 : -4, scale: 0.98, transition: { duration: 0.12 } }}
                transition={{ duration: reduce ? 0 : 0.18, ease: [0.2, 0.8, 0.2, 1] }}
                style={{
                  position: 'fixed',
                  left: pos.left,
                  top: pos.top,
                  bottom: pos.bottom,
                  width: 248,
                  transformOrigin: pos.top === undefined ? 'bottom left' : 'top left',
                }}
                className="z-[60] rounded-xl border border-input bg-card p-1.5 shadow-[0_24px_60px_-18px_rgba(8,10,28,0.55)]"
              >
                {ROLES.map(({ value, label, hint, icon: Icon }) => {
                  const on = value === role
                  return (
                    <button
                      key={value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={on}
                      onClick={() => pick(value)}
                      className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left outline-none transition-colors hover:bg-muted focus-visible:bg-muted"
                    >
                      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{label}</span>
                        <span className="block text-xs text-muted-foreground">{hint}</span>
                      </span>
                      <Check
                        className={cn('mt-0.5 size-4 shrink-0 text-primary', on ? 'opacity-100' : 'opacity-0')}
                        aria-hidden="true"
                      />
                    </button>
                  )
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  )
}
