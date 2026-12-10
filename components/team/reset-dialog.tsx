'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { KeyRound, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { LINK_HOURS, type TeamMember } from '@/lib/team-types'
import { cn } from '@/lib/utils'
import { displayName } from './delete-dialog'
import { Modal, modalButton } from './modal'

/** Confirmar antes de mandarle a alguien un enlace para cambiar su contraseña. */
export function ResetDialog({
  member,
  onClose,
  onConfirm,
}: {
  member: TeamMember | null
  onClose: () => void
  onConfirm: (member: TeamMember) => Promise<string | null>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Se recuerda la última persona para que el texto no desaparezca mientras la ventana se cierra.
  const [shown, setShown] = useState<TeamMember | null>(member)

  useEffect(() => {
    if (member) {
      setShown(member)
      setBusy(false)
      setError(null)
    }
  }, [member])

  async function send() {
    if (!member || busy) return
    setBusy(true)
    setError(null)
    const failure = await onConfirm(member)
    if (failure) {
      setError(failure)
      setBusy(false)
    }
  }

  const name = shown ? displayName(shown) : ''
  return (
    <Modal open={Boolean(member)} busy={busy} onClose={onClose} title="Send a reset link?">
      <div className="space-y-3 px-5 py-4 text-sm leading-relaxed">
        <p>
          {name} gets an email at <span className="font-medium">{shown?.email}</span> with a link to choose a new password.
        </p>
        <p className="text-muted-foreground">
          The link works for {LINK_HOURS} hours. Their current password keeps working until they use it.
        </p>
        <AnimatePresence initial={false}>
          {error && (
            <motion.p
              role="alert"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="text-destructive"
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
          type="button"
          data-autofocus
          onClick={() => void send()}
          disabled={busy}
          className={cn(modalButton, 'border-primary bg-primary text-primary-foreground hover:bg-primary/90')}
        >
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <KeyRound className="size-4" aria-hidden="true" />}
          {busy ? 'Sending…' : 'Send link'}
        </button>
      </div>
    </Modal>
  )
}
