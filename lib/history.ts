'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { HISTORY_COLUMNS } from './jobs'
import { supabase } from './supabase'
import type { Job, JobStatus } from './types'

/** Los grupos de resultado de la página Past searches. */
export type HistoryFilter = 'all' | 'ready' | 'review' | 'nomatch' | 'problem' | 'running'

export const HISTORY_FILTERS: { value: HistoryFilter; label: string; statuses: JobStatus[] | null }[] = [
  { value: 'all', label: 'All', statuses: null },
  { value: 'ready', label: 'Document ready', statuses: ['found'] },
  { value: 'review', label: 'Needs a look', statuses: ['no_document', 'ambiguous', 'manual_search'] },
  { value: 'nomatch', label: 'No match', statuses: ['not_found', 'no_suspect', 'unknown_location', 'unsupported'] },
  { value: 'problem', label: 'Problems', statuses: ['unreadable', 'captcha_timeout', 'error', 'cancelled'] },
  {
    value: 'running',
    label: 'In progress',
    statuses: ['pending', 'fetching', 'extracting', 'searching', 'downloading', 'awaiting_captcha'],
  },
]

export const PAGE_SIZE = 25

/**
 * El texto de búsqueda va dentro de un filtro de PostgREST: se quitan los caracteres que tienen
 * significado ahí (coma, paréntesis, comodines) para que nadie arme otro filtro escribiendo.
 */
function cleanQuery(query: string): string {
  return query.replace(/[,()%*\\:"']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function filtered(q: any, query: string, statuses: JobStatus[] | null) {
  const text = cleanQuery(query)
  if (text) q = q.or(`article_title.ilike.*${text}*,article_url.ilike.*${text}*,case_number.ilike.*${text}*`)
  if (statuses) q = q.in('status', statuses)
  return q
}

type State = {
  jobs: Job[]
  total: number
  counts: Record<HistoryFilter, number> | null
  loading: boolean
  loadingMore: boolean
  error: string | null
}

/**
 * Las búsquedas propias (la base de datos solo devuelve las tuyas), filtradas y de a PAGE_SIZE.
 * Las que siguen en curso se actualizan en vivo.
 */
export function useHistoryPage(query: string, filter: HistoryFilter) {
  const [state, setState] = useState<State>({
    jobs: [],
    total: 0,
    counts: null,
    loading: true,
    loadingMore: false,
    error: null,
  })
  const request = useRef(0)
  const statuses = HISTORY_FILTERS.find((f) => f.value === filter)!.statuses

  const fetchPage = useCallback(
    async (from: number) => {
      const sb = supabase()
      let q = sb.from('lookup_jobs').select(HISTORY_COLUMNS, { count: 'exact' })
      q = filtered(q, query, statuses)
      return q.order('created_at', { ascending: false }).range(from, from + PAGE_SIZE - 1)
    },
    [query, statuses],
  )

  // Primera página y conteos de cada grupo (los conteos respetan lo escrito en el buscador).
  useEffect(() => {
    const id = ++request.current
    setState((s) => ({ ...s, loading: true, error: null }))
    const sb = supabase()
    const counts = Promise.all(
      HISTORY_FILTERS.map(async (f) => {
        const { count } = await filtered(sb.from('lookup_jobs').select('id', { count: 'exact', head: true }), query, f.statuses)
        return [f.value, count ?? 0] as const
      }),
    )
    void Promise.all([fetchPage(0), counts]).then(([page, list]) => {
      if (id !== request.current) return
      if (page.error) {
        setState((s) => ({ ...s, loading: false, error: 'Couldn’t load your searches. Try again in a moment.' }))
        return
      }
      setState({
        jobs: (page.data ?? []) as unknown as Job[],
        total: page.count ?? 0,
        counts: Object.fromEntries(list) as Record<HistoryFilter, number>,
        loading: false,
        loadingMore: false,
        error: null,
      })
    })
  }, [query, fetchPage])

  const loadMore = useCallback(async () => {
    const id = request.current
    setState((s) => ({ ...s, loadingMore: true }))
    const from = state.jobs.length
    const page = await fetchPage(from)
    if (id !== request.current) return
    setState((s) => ({
      ...s,
      loadingMore: false,
      error: page.error ? 'Couldn’t load more. Try again.' : null,
      jobs: page.error ? s.jobs : [...s.jobs, ...((page.data ?? []) as unknown as Job[]).filter((j) => !s.jobs.some((k) => k.id === j.id))],
      total: page.count ?? s.total,
    }))
  }, [fetchPage, state.jobs.length])

  // En vivo: una búsqueda en curso que termina cambia de estado sin recargar la lista.
  useEffect(() => {
    const sb = supabase()
    const channel = sb
      .channel('lookup-jobs-history-page')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'lookup_jobs' }, (payload) => {
        const next = payload.new as Partial<Job> & { id: string }
        setState((s) => ({ ...s, jobs: s.jobs.map((j) => (j.id === next.id ? { ...j, ...pick(next) } : j)) }))
      })
      .subscribe()
    return () => {
      void sb.removeChannel(channel)
    }
  }, [])

  return { ...state, loadMore }
}

function pick(row: Partial<Job>): Partial<Job> {
  const out: Partial<Job> = {}
  for (const key of HISTORY_COLUMNS.split(',') as (keyof Job)[]) {
    if (key in row) (out as Record<string, unknown>)[key] = row[key]
  }
  return out
}

/** "Today", "Yesterday", "Mon, Dec 7" o "Nov 12, 2025" para agrupar por día. */
export function dayLabel(iso: string): string {
  const d = new Date(iso)
  const today = new Date()
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const days = Math.round((start(today) - start(d)) / 86_400_000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (d.getFullYear() === today.getFullYear()) {
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function timeOfDay(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false })
}
