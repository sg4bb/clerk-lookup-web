'use client'

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { FileSearch } from 'lucide-react'
import Link from 'next/link'
import { useLayoutEffect, useRef, useState } from 'react'
import { ago, jobTitle, OUTCOME_LABEL } from '@/lib/format'
import { isFinal, type Job } from '@/lib/types'
import { cn } from '@/lib/utils'

const EASE = [0.2, 0.8, 0.2, 1] as const
const MOVE = { duration: 0.5, ease: EASE }

export function Dot({ job }: { job: Job }) {
  const tone =
    job.status === 'found'
      ? 'bg-seal'
      : !isFinal(job.status)
        ? 'bg-primary motion-safe:animate-pulse'
        : job.status === 'error' || job.status === 'captcha_timeout' || job.status === 'unreadable'
          ? 'bg-destructive'
          : 'bg-input'
  return <span aria-hidden="true" className={cn('mt-[0.45rem] size-2 shrink-0 rounded-full', tone)} />
}

/** Una búsqueda en la lista: punto de color, título, resultado (y número de caso) y cuándo. */
export function HistoryRow({
  job,
  active,
  when,
  onSelect,
}: {
  job: Job
  active: boolean
  when: string
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'group flex w-full items-start gap-3 px-2 py-3 text-left transition-colors hover:bg-muted/60',
        active && 'bg-muted/60',
      )}
    >
      <Dot job={job} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.95rem] font-medium">{jobTitle(job)}</span>
        <span className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
          <span>{OUTCOME_LABEL[job.status]}</span>
          {job.case_number && <span className="case-number font-medium">{job.case_number}</span>}
        </span>
      </span>
      <span className="shrink-0 pt-0.5 text-sm text-muted-foreground tabular-nums">{when}</span>
    </button>
  )
}

/**
 * Anima el alto cuando cambia lo de adentro (esqueleto → lista, búsqueda nueva, cerrar un caso), en vez
 * de saltar. Recorta solo mientras se mueve: quieto, lo de adentro puede salirse del borde (sombras,
 * sellos de la carpeta).
 */
export function AutoHeight({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion()
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | 'auto'>('auto')
  const [moving, setMoving] = useState(false)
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
      onAnimationStart={() => setMoving(true)}
      onAnimationComplete={() => setMoving(false)}
      style={{ overflow: moving ? 'hidden' : 'visible' }}
    >
      {/* flow-root: el margen de arriba del contenido cuenta en la medida y no queda recortado. */}
      <div ref={inner} className="relative" style={{ display: 'flow-root' }}>
        {children}
      </div>
    </motion.div>
  )
}

/** Mientras llega la lista: tres filas con la forma de las de verdad. */
export function Skeleton({ rows = 3, className = 'mt-3' }: { rows?: number; className?: string }) {
  const widths = [0.72, 0.55, 0.64, 0.6, 0.7, 0.5]
  return (
    <ul aria-hidden="true" className={cn('divide-y border-y', className)}>
      {widths.slice(0, rows).map((w, i) => (
        <li key={i} className="flex items-start gap-3 px-2 py-3">
          <span className="mt-[0.45rem] size-2 shrink-0 rounded-full bg-muted motion-safe:animate-pulse" />
          <span className="min-w-0 flex-1 space-y-2 py-0.5">
            <span className="block h-3.5 rounded-full bg-muted motion-safe:animate-pulse" style={{ width: `${w * 100}%` }} />
            <span className="block h-3 w-28 rounded-full bg-muted/70 motion-safe:animate-pulse" />
          </span>
          <span className="mt-1 block h-3 w-12 shrink-0 rounded-full bg-muted/70 motion-safe:animate-pulse" />
        </li>
      ))}
    </ul>
  )
}

export function History({
  jobs,
  loading,
  activeId,
  onSelect,
}: {
  jobs: Job[]
  loading: boolean
  activeId: string | null
  onSelect: (id: string) => void
}) {
  const reduce = useReducedMotion()
  const view = loading ? 'loading' : jobs.length === 0 ? 'empty' : 'list'
  return (
    <section aria-labelledby="history-title" aria-busy={loading}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="history-title" className="font-display text-xl font-medium">
          Recent searches
        </h2>
        {/* Las últimas cinco; todas, con búsqueda y filtros, en /history. */}
        <AnimatePresence initial={false}>
          {view === 'list' && (
            <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
              <Link
                href="/history"
                className="text-sm font-medium text-primary underline-offset-4 transition-colors hover:underline"
              >
                See all
              </Link>
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <AutoHeight>
        <AnimatePresence initial={false} mode="wait">
          {view === 'loading' && (
            <motion.div key="loading" exit={{ opacity: 0, transition: { duration: 0.2 } }}>
              <Skeleton />
            </motion.div>
          )}
          {view === 'empty' && (
            <motion.div
              key="empty"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.2 } }}
              className="mt-3 flex items-center gap-3.5 rounded-2xl border border-dashed border-input bg-card/60 px-4 py-4"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <FileSearch className="size-[1.1rem]" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-[0.95rem] font-medium">No searches yet</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">
                  Paste a news link above. Your searches will be listed here.
                </span>
              </span>
            </motion.div>
          )}
          {view === 'list' && (
            <motion.ul key="list" exit={{ opacity: 0, transition: { duration: 0.2 } }} className="mt-3 divide-y border-y">
              {/* Las filas entran una tras otra al llegar; una búsqueda nueva aparece arriba y las demás bajan. */}
              <AnimatePresence initial={!reduce}>
                {jobs.map((job, i) => (
                  <motion.li
                    key={job.id}
                    layout={reduce ? false : 'position'}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      transition: { duration: 0.4, ease: EASE, delay: reduce ? 0 : 0.04 + Math.min(i, 10) * 0.035 },
                    }}
                    exit={{ opacity: 0, transition: { duration: 0.2 } }}
                    transition={MOVE}
                  >
                    <HistoryRow
                      job={job}
                      active={job.id === activeId}
                      when={ago(job.created_at)}
                      onSelect={() => onSelect(job.id)}
                    />
                  </motion.li>
                ))}
              </AnimatePresence>
            </motion.ul>
          )}
        </AnimatePresence>
      </AutoHeight>
    </section>
  )
}
