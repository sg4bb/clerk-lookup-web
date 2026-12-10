'use client'

import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import { Loader2, Send, ShieldCheck, UserRound } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import type { Role } from '@/lib/auth'
import { LINK_HOURS, NAME_MAX } from '@/lib/team-types'
import { cn } from '@/lib/utils'
import { Modal, modalButton } from './modal'

const input =
  'mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary focus:ring-3 focus:ring-primary/20'

const ROLES: { value: Role; label: string; hint: string; icon: typeof UserRound }[] = [
  { value: 'user', label: 'User', hint: 'Searches and their results', icon: UserRound },
  { value: 'admin', label: 'Admin', hint: 'Also manages the team', icon: ShieldCheck },
]

/** Invitar: correo, nombre (opcional) y rol. Supabase manda el correo; el enlace vale 24 h. */
export function InviteDialog({
  open,
  onClose,
  onInvite,
}: {
  open: boolean
  onClose: () => void
  onInvite: (email: string, name: string, role: Role) => Promise<string | null>
}) {
  const id = useId()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState<Role>('user')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Cada vez que se abre, empieza en blanco.
  useEffect(() => {
    if (!open) return
    setEmail('')
    setName('')
    setRole('user')
    setError(null)
    setBusy(false)
  }, [open])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.')
      return
    }
    setBusy(true)
    setError(null)
    const failure = await onInvite(email.trim(), name.trim(), role)
    if (failure) {
      setError(failure)
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      busy={busy}
      onClose={onClose}
      title="Invite someone"
      description={`They get an email with a link to choose their password. The link works for ${LINK_HOURS} hours.`}
    >
      <form onSubmit={submit} noValidate>
        <div className="space-y-4 px-5 py-4">
          <div>
            <label htmlFor={`${id}-email`} className="text-xs text-muted-foreground">
              Email
            </label>
            <input
              id={`${id}-email`}
              data-autofocus
              type="email"
              autoComplete="off"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
              placeholder="name@company.com"
              className={input}
            />
          </div>
          <div>
            <label htmlFor={`${id}-name`} className="text-xs text-muted-foreground">
              Name <span className="text-muted-foreground/70">(optional)</span>
            </label>
            <input
              id={`${id}-name`}
              type="text"
              autoComplete="off"
              maxLength={NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, NAME_MAX))}
              disabled={busy}
              placeholder="How the team will see them"
              className={input}
            />
          </div>
          <div>
            <p id={`${id}-role`} className="text-xs text-muted-foreground">
              Role
            </p>
            <LayoutGroup id={`${id}-roles`}>
              <div role="radiogroup" aria-labelledby={`${id}-role`} className="mt-1.5 grid grid-cols-2 gap-2">
                {ROLES.map(({ value, label, hint, icon: Icon }) => {
                  const on = role === value
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      disabled={busy}
                      onClick={() => setRole(value)}
                      className={cn(
                        'relative rounded-xl border px-3 py-2.5 text-left transition-colors duration-200',
                        on ? 'border-primary/55' : 'border-input hover:bg-muted/60',
                      )}
                    >
                      {on && (
                        <motion.span
                          layoutId="invite-role"
                          transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                          className="absolute inset-0 rounded-xl bg-primary/10"
                        />
                      )}
                      <span className="relative flex items-center gap-1.5 text-sm font-medium">
                        <Icon className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        {label}
                      </span>
                      <span className="relative mt-0.5 block text-xs text-muted-foreground">{hint}</span>
                    </button>
                  )
                })}
              </div>
            </LayoutGroup>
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
          <button type="button" onClick={onClose} disabled={busy} className={cn(modalButton, 'border-input hover:bg-muted')}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className={cn(modalButton, 'border-primary bg-primary text-primary-foreground hover:bg-primary/90')}
          >
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
            {busy ? 'Sending…' : 'Send invite'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
