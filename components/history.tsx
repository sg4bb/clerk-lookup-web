'use client'

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useLayoutEffect, useRef, useState } from 'react'
import { ago, jobTitle, OUTCOME_LABEL } from '@/lib/format'
import { isFinal, type Job } from '@/lib/types'
import { cn } from '@/lib/utils'

const EASE = [0.2, 0.8, 0.2, 1] as const
const MOVE = { duration: 0.5, ease: EASE }

function Dot({ job }: { job: Job }) {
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

/** Anima el alto cuando cambia lo de adentro (esqueleto → lista, búsqueda nueva), en vez de saltar. */
function AutoHeight({ children }: { children: React.ReactNode }) {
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
    <motion.div initial={false} animate={{ height }} transition={reduce ? { duration: 0 } : MOVE} style={{ overflow: 'hidden' }}>
      <div ref={inner} className="relative">
        {children}
      </div>
    </motion.div>
  )
}

/** Mientras llega la lista: tres filas con la forma de las de verdad. */
function Skeleton() {
  return (
    <ul aria-hidden="true" className="mt-3 divide-y border-y">
      {[0.72, 0.55, 0.64].map((w, i) => (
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
      <h2 id="history-title" className="font-display text-xl font-medium">
        Past searches
      </h2>
      <AutoHeight>
        <AnimatePresence initial={false} mode="wait">
          {view === 'loading' && (
            <motion.div key="loading" exit={{ opacity: 0, transition: { duration: 0.2 } }}>
              <Skeleton />
            </motion.div>
          )}
          {view === 'empty' && (
            <motion.p
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: 0.35 } }}
              exit={{ opacity: 0, transition: { duration: 0.2 } }}
              className="mt-3 max-w-[52ch] text-[0.95rem] text-muted-foreground"
            >
              No searches yet. Paste a news link above and it will be listed here.
            </motion.p>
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
                    <button
                      type="button"
                      onClick={() => onSelect(job.id)}
                      aria-current={job.id === activeId ? 'true' : undefined}
                      className={cn(
                        'group flex w-full items-start gap-3 px-2 py-3 text-left transition-colors hover:bg-muted/60',
                        job.id === activeId && 'bg-muted/60',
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
                      <span className="shrink-0 pt-0.5 text-sm text-muted-foreground">{ago(job.created_at)}</span>
                    </button>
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
