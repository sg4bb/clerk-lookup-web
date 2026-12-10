'use client'

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

/**
 * Ventana para Team (invitar, mandar enlace de cambio): fondo oscurecido, entra con un resorte suave,
 * se cierra con Escape o tocando fuera (salvo mientras trabaja) y devuelve el foco a donde estaba.
 */
export function Modal({
  open,
  busy,
  title,
  description,
  onClose,
  children,
}: {
  open: boolean
  busy?: boolean
  title: string
  description?: React.ReactNode
  onClose: () => void
  children: React.ReactNode
}) {
  const reduce = useReducedMotion()
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] grid place-items-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.2 }}
            className="absolute inset-0 bg-[rgba(8,10,28,0.55)] backdrop-blur-[2px]"
            onClick={() => !busy && onClose()}
          />
          <Panel title={title} description={description} busy={Boolean(busy)} onClose={onClose} reduce={Boolean(reduce)}>
            {children}
          </Panel>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

function Panel({
  title,
  description,
  busy,
  onClose,
  reduce,
  children,
}: {
  title: string
  description?: React.ReactNode
  busy: boolean
  onClose: () => void
  reduce: boolean
  children: React.ReactNode
}) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const returnTo = document.activeElement as HTMLElement | null
    const t = window.setTimeout(
      () => panel.current?.querySelector<HTMLElement>('[data-autofocus], input, button[type="submit"]')?.focus(),
      reduce ? 0 : 120,
    )
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.clearTimeout(t)
      document.body.style.overflow = overflow
      returnTo?.focus?.()
    }
  }, [reduce])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !busy && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  return (
    <motion.div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.14 } }}
      transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 34 }}
      className="relative w-full max-w-[26rem] overflow-hidden rounded-2xl border border-input bg-card shadow-[0_30px_80px_-24px_rgba(8,10,28,0.7)]"
    >
      <div className="flex items-start gap-3 border-b px-5 pt-5 pb-4">
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-title`} className="font-display text-[1.45rem] leading-tight font-medium tracking-tight">
            {title}
          </h2>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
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
      {children}
    </motion.div>
  )
}

export const modalButton =
  'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-sm font-medium transition-colors disabled:cursor-not-allowed'
