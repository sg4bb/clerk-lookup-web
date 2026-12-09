'use client'

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Loader2, Trash2, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { TeamMember } from '@/lib/team-types'
import { cn } from '@/lib/utils'

export function displayName(member: Pick<TeamMember, 'name' | 'email'>) {
  return member.name ?? member.email.split('@')[0]
}

/**
 * Confirmación para borrar una cuenta: hay que escribir su correo, y se elige si sus búsquedas y PDF
 * se borran también. Mientras se borra no se puede cerrar.
 */
export function DeleteDialog({
  member,
  onClose,
  onConfirm,
}: {
  member: TeamMember | null
  onClose: () => void
  onConfirm: (member: TeamMember, purge: boolean) => Promise<string | null>
}) {
  const reduce = useReducedMotion()
  return createPortal(
    <AnimatePresence>
      {member && (
        <div className="fixed inset-0 z-[70] grid place-items-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.2 }}
            className="absolute inset-0 bg-[rgba(8,10,28,0.55)] backdrop-blur-[2px]"
            onClick={onClose}
          />
          <Panel key={member.id} member={member} onClose={onClose} onConfirm={onConfirm} reduce={Boolean(reduce)} />
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

function Panel({
  member,
  onClose,
  onConfirm,
  reduce,
}: {
  member: TeamMember
  onClose: () => void
  onConfirm: (member: TeamMember, purge: boolean) => Promise<string | null>
  reduce: boolean
}) {
  const id = useId()
  const [typed, setTyped] = useState('')
  const [purge, setPurge] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const returnTo = useRef<Element | null>(null)
  const name = displayName(member)
  const matches = typed.trim().toLowerCase() === member.email.toLowerCase()

  useEffect(() => {
    returnTo.current = document.activeElement
    const t = window.setTimeout(() => input.current?.focus(), reduce ? 0 : 120)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.clearTimeout(t)
      document.body.style.overflow = overflow
      ;(returnTo.current as HTMLElement | null)?.focus?.()
    }
  }, [reduce])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !busy && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!matches || busy) return
    setBusy(true)
    setError(null)
    const failure = await onConfirm(member, purge)
    if (failure) {
      setError(failure)
      setBusy(false)
    }
  }

  const searches = member.searches
  return (
    <motion.form
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-desc`}
      onSubmit={submit}
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.14 } }}
      transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }}
      className="relative w-full max-w-[26rem] overflow-hidden rounded-2xl border border-input bg-card shadow-[0_30px_80px_-24px_rgba(8,10,28,0.7)]"
    >
      <div className="flex items-start gap-3 border-b px-5 pt-5 pb-4">
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-title`} className="font-display text-[1.45rem] leading-tight font-medium tracking-tight">
            Delete {name}?
          </h2>
          <p id={`${id}-desc`} className="mt-1 text-sm text-muted-foreground">
            They lose access right away. This can’t be undone.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Close"
          className="grid size-8 shrink-0 place-items-center rounded-md border border-input text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="space-y-4 px-5 py-4">
        {searches > 0 ? (
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={purge}
              onChange={(event) => setPurge(event.target.checked)}
              disabled={busy}
              className="mt-0.5 size-4 shrink-0 accent-[var(--destructive)]"
            />
            <span className="text-sm">
              <span className="block">
                Also delete their {searches} {searches === 1 ? 'search' : 'searches'} and the PDFs
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                If you leave this off, they stay saved in the database, but nobody sees them in the portal.
              </span>
            </span>
          </label>
        ) : (
          <p className="text-sm text-muted-foreground">They don’t have any saved searches.</p>
        )}

        <div>
          <label htmlFor={`${id}-email`} className="text-xs text-muted-foreground">
            Type their email to confirm
          </label>
          <input
            ref={input}
            id={`${id}-email`}
            type="email"
            autoComplete="off"
            spellCheck={false}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            disabled={busy}
            placeholder={member.email}
            className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary focus:ring-3 focus:ring-primary/20"
          />
        </div>

        <AnimatePresence initial={false}>
          {error && (
            <motion.p
              role="alert"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="text-sm text-destructive"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <div className="flex justify-end gap-2 px-5 pb-5">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="h-9 rounded-lg border border-input px-3.5 text-sm font-medium transition-colors hover:bg-muted"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!matches || busy}
          className={cn(
            'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-sm font-medium transition-colors',
            matches
              ? 'border-destructive/60 bg-destructive/10 text-destructive hover:bg-destructive/20'
              : 'cursor-not-allowed border-input text-muted-foreground opacity-60',
          )}
        >
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Trash2 className="size-4" aria-hidden="true" />}
          {busy ? 'Deleting…' : 'Delete user'}
        </button>
      </div>
    </motion.form>
  )
}
