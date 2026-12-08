'use client'

import { AnimatePresence, motion, useDragControls } from 'framer-motion'
import { GripHorizontal, Minus, RotateCw, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Job } from '@/lib/types'

// El worker deja la casilla centrada en un navegador remoto de este tamaño exacto.
const VIEW_W = 540
const VIEW_H = 700
const CHROME_H = 96 // cabecera + pie de la ventana

function useCountdown(expiresAt: string | null): string | null {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!expiresAt) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [expiresAt])
  if (!expiresAt) return null
  const left = Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 1000))
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
}

function useScale(): number {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const fit = () =>
      setScale(Math.min(1, (window.innerHeight - CHROME_H - 32) / VIEW_H, (window.innerWidth - 24) / VIEW_W))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  return Math.max(0.45, scale)
}

export function CaptchaWindow({
  job,
  open,
  onOpenChange,
}: {
  job: Job | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const active = Boolean(job && job.status === 'awaiting_captcha' && job.live_view_url)
  const countdown = useCountdown(active ? (job?.captcha_expires_at ?? null) : null)
  const scale = useScale()
  const controls = useDragControls()
  // Cambiar la clave vuelve a cargar la transmisión. El navegador remoto no se
  // reinicia: la búsqueda y la casilla siguen donde estaban.
  const [viewKey, setViewKey] = useState(0)
  const bounds = useRef<HTMLDivElement>(null)

  return (
    // La ventana y la pastilla van ancladas a la misma esquina (una encima de la otra): antes compartían
    // una fila y, al minimizar, la pastilla empujaba la ventana hacia la izquierda mientras se iba.
    <div ref={bounds} className="pointer-events-none fixed inset-0 z-50">
      <AnimatePresence>
        {active && open && (
          <motion.div
            key="window"
            role="dialog"
            aria-label="Portal verification"
            drag
            dragListener={false}
            dragControls={controls}
            dragConstraints={bounds}
            dragMomentum={false}
            dragElastic={0.06}
            // Crece desde la esquina de la pastilla y, al minimizar, se encoge y se desvanece hacia ella.
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
            style={{ width: VIEW_W * scale, transformOrigin: 'bottom right' }}
            className="pointer-events-auto absolute right-3 bottom-3 overflow-hidden rounded-xl border border-input bg-card shadow-[0_30px_70px_-20px_rgba(8,10,28,0.65)] sm:right-5 sm:bottom-5"
          >
            <div
              onPointerDown={(event) => controls.start(event)}
              className="flex h-12 cursor-grab touch-none items-center gap-2.5 border-b px-3.5 select-none active:cursor-grabbing"
            >
              <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
              <span className="text-sm font-medium">Verification</span>
              <GripHorizontal className="size-4 text-muted-foreground/60" aria-hidden="true" />
              <span className="ml-auto text-sm text-muted-foreground">
                <span className="tabular font-medium text-foreground">{countdown}</span> left
              </span>
              <button
                type="button"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => setViewKey((k) => k + 1)}
                aria-label="Reload the view"
                title="Reload the view"
                className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <RotateCw className="size-3.5" />
              </button>
              <button
                type="button"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => onOpenChange(false)}
                aria-label="Minimize the verification window"
                className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Minus className="size-4" />
              </button>
            </div>

            <div style={{ height: VIEW_H * scale }} className="relative overflow-hidden bg-white">
              <iframe
                key={viewKey}
                title="Portal verification box"
                src={job?.live_view_url ?? undefined}
                sandbox="allow-same-origin allow-scripts"
                allow="clipboard-read; clipboard-write"
                style={{
                  width: VIEW_W,
                  height: VIEW_H,
                  transform: `scale(${scale})`,
                  transformOrigin: 'top left',
                }}
                className="block border-0"
              />
            </div>

            <p className="flex h-12 items-center border-t px-3.5 text-sm text-muted-foreground">
              Tick the box, or type the answer and press Enter. If the view freezes, reload it with ↻ above.
            </p>
          </motion.div>
        )}

        {active && !open && (
          <motion.button
            key="pill"
            type="button"
            onClick={() => onOpenChange(true)}
            // Aparece cuando la ventana ya se está guardando en la misma esquina.
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1, transition: { delay: 0.08, duration: 0.2 } }}
            exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.12 } }}
            style={{ transformOrigin: 'bottom right' }}
            className="pointer-events-auto absolute right-3 bottom-3 flex h-11 items-center gap-2.5 rounded-full bg-primary pr-4 pl-3.5 text-sm font-medium text-primary-foreground shadow-[0_14px_30px_-12px_rgba(47,60,192,0.8)] sm:right-5 sm:bottom-5"
          >
            <ShieldCheck className="size-4" aria-hidden="true" />
            Needs your verification
            <span className="tabular opacity-80">{countdown}</span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  )
}
