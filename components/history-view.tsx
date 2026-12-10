'use client'

import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion'
import {
  CircleAlert,
  CircleCheck,
  CircleSlash,
  FileQuestion,
  Hourglass,
  Loader2,
  Search,
  SearchX,
  Sparkles,
  X,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { dayLabel, HISTORY_FILTERS, timeOfDay, useHistoryPage, type HistoryFilter } from '@/lib/history'
import type { Job } from '@/lib/types'
import { cn } from '@/lib/utils'
import { AutoHeight, HistoryRow, Skeleton } from './history'

const EASE = [0.2, 0.8, 0.2, 1] as const
const MOVE = { duration: 0.5, ease: EASE }

/** Agrupa por día, en el orden en que vienen (de la más nueva a la más vieja). */
function byDay(jobs: Job[]): { day: string; jobs: Job[] }[] {
  const groups: { day: string; jobs: Job[] }[] = []
  for (const job of jobs) {
    const day = dayLabel(job.created_at)
    const last = groups[groups.length - 1]
    if (last?.day === day) last.jobs.push(job)
    else groups.push({ day, jobs: [job] })
  }
  return groups
}

export function HistoryView() {
  const reduce = useReducedMotion()
  const router = useRouter()
  const [typed, setTyped] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<HistoryFilter>('all')
  const { jobs, total, counts, loading, loadingMore, error, loadMore } = useHistoryPage(query, filter)

  // Se busca cuando se deja de escribir un momento, no con cada letra.
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(typed.trim()), 300)
    return () => window.clearTimeout(t)
  }, [typed])

  const groups = useMemo(() => byDay(jobs), [jobs])
  const searching = query.length > 0
  const nothingAtAll = !loading && !searching && filter === 'all' && total === 0
  const view = loading && jobs.length === 0 ? 'loading' : nothingAtAll ? 'none' : jobs.length === 0 ? 'nomatch' : 'list'
  const left = total - jobs.length

  function open(id: string) {
    router.push(`/?job=${id}`)
  }

  function clear() {
    setTyped('')
    setQuery('')
    setFilter('all')
  }

  return (
    <main className="relative mx-auto w-full max-w-3xl flex-1 px-5 pb-20">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduce ? 0 : 0.55, ease: EASE }}
        className="pt-12 sm:pt-16"
      >
        <h1 className="font-display text-[2.6rem] leading-[1.04] font-medium tracking-tight sm:text-[3.2rem]">
          Past searches
        </h1>
        <p className="mt-3 max-w-[60ch] text-[1.02rem] leading-relaxed text-muted-foreground">
          Every search you’ve run. Open one to see its result again.
        </p>
      </motion.div>

      {/* Buscador */}
      <div className="relative mt-8">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          type="search"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Headline, link or case number"
          aria-label="Search your past searches"
          style={{ paddingLeft: '2.5rem', paddingRight: '2.5rem' }}
          className="h-11 w-full rounded-xl border border-input bg-card text-[0.95rem] outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary focus:ring-3 focus:ring-primary/20 [&::-webkit-search-cancel-button]:hidden"
        />
        <AnimatePresence initial={false}>
          {typed && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ duration: 0.15 }}
              onClick={() => setTyped('')}
              aria-label="Clear the search"
              className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              {loading && typed.trim() === query ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <X className="size-4" aria-hidden="true" />
              )}
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Filtros por resultado */}
      <LayoutGroup id="history-filters">
        {/* Ocupan todo el ancho del buscador: en fila en escritorio, de a dos en el teléfono. */}
        <div role="tablist" aria-label="Show" className="mt-3 mb-5 grid grid-cols-2 gap-1.5 sm:flex">
          {HISTORY_FILTERS.map((f) => {
            const on = filter === f.value
            return (
              <button
                key={f.value}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setFilter(f.value)}
                className={cn(
                  'relative inline-flex h-8 min-w-0 items-center justify-center gap-1.5 rounded-full border px-3 text-sm whitespace-nowrap transition-colors duration-300 sm:flex-auto',
                  on ? 'border-primary/50 text-foreground' : 'border-border text-muted-foreground hover:text-foreground',
                )}
              >
                {on && (
                  <motion.span
                    layoutId="history-filter"
                    transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-primary/10"
                  />
                )}
                <span className="relative">{f.label}</span>
                <span className="relative grid text-xs text-muted-foreground tabular-nums">
                  <AnimatePresence initial={false} mode="popLayout">
                    <motion.span
                      key={counts ? counts[f.value] : '–'}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      style={{ gridArea: '1 / 1' }}
                    >
                      {counts ? counts[f.value] : '–'}
                    </motion.span>
                  </AnimatePresence>
                </span>
              </button>
            )
          })}
        </div>
      </LayoutGroup>

      <AutoHeight>
        <AnimatePresence initial={false} mode="wait">
          {view === 'loading' && (
            <motion.div key="loading" exit={{ opacity: 0, transition: { duration: 0.2 } }}>
              <Skeleton rows={6} className="" />
            </motion.div>
          )}

          {view === 'none' && (
            <motion.div
              key="none"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.2 } }}
            >
              <EmptyGroup filter="all" query={null} onClear={clear} />
            </motion.div>
          )}

          {view === 'nomatch' && (
            <motion.div
              key={`nomatch-${filter}-${searching}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE } }}
              exit={{ opacity: 0, transition: { duration: 0.2 } }}
            >
              <EmptyGroup filter={filter} query={searching ? query : null} onClear={clear} />
            </motion.div>
          )}

          {view === 'list' && (
            <motion.div
              key="list"
              exit={{ opacity: 0, transition: { duration: 0.2 } }}
              className={cn('transition-opacity duration-300', loading && 'opacity-60')}
            >
              <AnimatePresence initial={!reduce} mode="popLayout">
                {groups.map((group, g) => (
                  <motion.section
                    key={group.day}
                    layout={reduce ? false : 'position'}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE, delay: reduce ? 0 : Math.min(g, 6) * 0.05 } }}
                    exit={{ opacity: 0, transition: { duration: 0.2 } }}
                    transition={MOVE}
                    aria-label={group.day}
                    className="w-full pb-5"
                  >
                    <h2 className="px-2 pb-1.5 text-xs font-medium text-muted-foreground">{group.day}</h2>
                    <ul className="divide-y border-y">
                      <AnimatePresence initial={false}>
                        {group.jobs.map((job) => (
                          <motion.li
                            key={job.id}
                            layout={reduce ? false : 'position'}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1, transition: { duration: 0.35 } }}
                            exit={{ opacity: 0, transition: { duration: 0.2 } }}
                            transition={MOVE}
                          >
                            <HistoryRow
                              job={job}
                              active={false}
                              when={timeOfDay(job.created_at)}
                              onSelect={() => open(job.id)}
                            />
                          </motion.li>
                        ))}
                      </AnimatePresence>
                    </ul>
                  </motion.section>
                ))}
              </AnimatePresence>

              {/* Cuántas se ven y, si quedan, para traer más */}
              <div className="flex flex-col items-center gap-3 pt-2 pb-1">
                <p className="text-xs text-muted-foreground tabular-nums">
                  Showing {jobs.length} of {total}
                </p>
                {left > 0 && (
                  <button
                    type="button"
                    onClick={() => void loadMore()}
                    disabled={loadingMore}
                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-input px-4 text-sm font-medium transition-colors hover:bg-muted disabled:cursor-wait"
                  >
                    {loadingMore && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                    {loadingMore ? 'Loading…' : `Load ${Math.min(left, 25)} more`}
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </AutoHeight>

      <AnimatePresence>
        {error && (
          <motion.p
            role="alert"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-4 text-center text-sm text-destructive"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
    </main>
  )
}

const EMPTY: Record<HistoryFilter, { icon: LucideIcon; title: string; text: string }> = {
  all: { icon: Sparkles, title: 'No searches yet', text: 'Paste a news link in Lookup and it will be listed here.' },
  ready: {
    icon: CircleCheck,
    title: 'No documents ready here',
    text: 'Searches where the case and its PDF were found show up in this group.',
  },
  review: {
    icon: FileQuestion,
    title: 'Nothing needs a look',
    text: 'Cases without a document, stories with several possible cases and searches to finish by hand land here.',
  },
  nomatch: {
    icon: CircleSlash,
    title: 'No searches without a match',
    text: 'Stories with no matching case, no name, an unclear place or outside Florida show up here.',
  },
  problem: {
    icon: CircleAlert,
    title: 'No problems',
    text: 'Searches that couldn’t read the story, ran out of time on the verification or got interrupted show up here.',
  },
  running: {
    icon: Hourglass,
    title: 'Nothing running right now',
    text: 'While a search is looking for the case, it shows up here with its progress.',
  },
}

/** Grupo vacío o búsqueda sin resultados: qué significa y qué hacer. */
function EmptyGroup({ filter, query, onClear }: { filter: HistoryFilter; query: string | null; onClear: () => void }) {
  const base = EMPTY[filter]
  const Icon = query ? SearchX : base.icon
  const title = query ? `Nothing matches “${query}”` : base.title
  const text = query
    ? filter === 'all'
      ? 'Try part of the headline, the site’s name or the case number.'
      : `There’s nothing with that in ${HISTORY_FILTERS.find((f) => f.value === filter)!.label}. Try All or another word.`
    : base.text
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-input bg-card/60 px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-4 max-w-[36ch] truncate font-display text-[1.3rem] leading-tight font-medium">{title}</p>
      <p className="mt-2 max-w-[46ch] text-sm leading-relaxed text-muted-foreground">{text}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {(query || filter !== 'all') && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex h-9 items-center rounded-lg border border-input px-3.5 text-sm font-medium transition-colors hover:bg-muted"
          >
            {query ? 'Clear search and filters' : 'Show all searches'}
          </button>
        )}
        {(filter === 'running' || filter === 'all') && !query && (
          <Link
            href="/"
            className="inline-flex h-9 items-center rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {filter === 'all' ? 'Go to Lookup' : 'Start a search'}
          </Link>
        )}
      </div>
    </div>
  )
}
