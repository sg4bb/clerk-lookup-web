'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { isFinal, type Job } from './types'

const TABLE = 'lookup_jobs'
const BUCKET = 'incident-reports'
// Sin "result" ni "query": son grandes y la pantalla no los usa.
const COLUMNS =
  'id,created_at,finished_at,article_url,article_text,status,status_detail,live_view_url,captcha_expires_at,' +
  'article_title,extraction,case_number,document_name,confidence,related_cases,pdf_path,' +
  'support_document_name,support_pdf_path,people_searched,closest_case,agency_case_number,jail_booking,' +
  'missing_document,manual_search,tied_cases'
export const HISTORY_COLUMNS = 'id,created_at,article_url,article_title,status,status_detail,case_number,confidence'

/** La base de datos no dejó crear la búsqueda por uno de sus topes (sql/011: búsquedas en curso o
 * por hora). El mensaje ya viene escrito para mostrárselo al usuario. */
export class JobLimitError extends Error {}

/** Crea el pedido. El worker lo toma de la cola por su cuenta. Con `articleText` (la nota pegada
 * porque el sitio no dejó leerla) el worker no abre el sitio y lee ese texto. */
export async function createJob(articleUrl: string, articleText?: string): Promise<Job> {
  const { data, error } = await supabase()
    .from(TABLE)
    .insert(articleText ? { article_url: articleUrl, article_text: articleText } : { article_url: articleUrl })
    .select(COLUMNS)
    .single()
  if (error?.code === 'P0001' && error.message) throw new JobLimitError(error.message)
  if (error || !data) throw new Error(error?.message ?? 'Could not create the search')
  return data as unknown as Job
}

/** Sigue un pedido en vivo: Realtime, con una consulta periódica de respaldo.
 *
 * `seed`: la fila recién creada, para mostrarla sin esperar la primera consulta (al seguir con el
 * texto pegado, la secuencia en pantalla no se vacía entre un pedido y el otro). */
export function useJob(id: string | null, seed?: Job | null): { job: Job | null; missing: boolean } {
  const [job, setJob] = useState<Job | null>(null)
  const [missing, setMissing] = useState(false)
  const finalRef = useRef(false)

  useEffect(() => {
    const first = seed && seed.id === id ? seed : null
    setJob(first)
    setMissing(false)
    finalRef.current = first ? isFinal(first.status) : false
    if (!id) return

    const sb = supabase()
    let alive = true
    const accept = (next: Job) => {
      finalRef.current = isFinal(next.status)
      setJob(next)
    }
    const load = async () => {
      const { data, error } = await sb.from(TABLE).select(COLUMNS).eq('id', id).maybeSingle()
      if (!alive || error) return
      if (data) accept(data as unknown as Job)
      else setMissing(true)
    }
    void load()

    const channel = sb
      .channel(`lookup-job-${id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: TABLE, filter: `id=eq.${id}` },
        (payload) => {
          if (!alive) return
          setJob((previous) => {
            const next = { ...(previous ?? {}), ...(payload.new as Partial<Job>) } as Job
            finalRef.current = isFinal(next.status)
            return next
          })
        },
      )
      .subscribe()

    // Respaldo por si Realtime se cae o un aviso se pierde.
    const timer = window.setInterval(() => {
      if (!finalRef.current) void load()
    }, 4000)

    return () => {
      alive = false
      window.clearInterval(timer)
      void sb.removeChannel(channel)
    }
    // seed solo cuenta al cambiar de pedido: después manda lo que diga la tabla.
  }, [id])

  return { job, missing }
}

/** Cuántas búsquedas recientes se ven bajo el formulario de Lookup (el resto, en /history). */
export const HOME_HISTORY = 5

/** Últimas búsquedas del usuario. Cambia `refreshKey` para volver a cargarlas.
 *
 * Los pedidos de la lista que no están abiertos también se actualizan: con Realtime y, mientras
 * alguno siga en curso o en cola, con una consulta cada pocos segundos de respaldo (dos pedidos
 * a la vez: el que no estaba abierto se quedaba en "In progress" hasta abrirlo). */
export function useHistory(
  refreshKey: string,
  enabled: boolean,
  userId: string | null,
): { jobs: Job[]; loading: boolean } {
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const pendingRef = useRef(false)

  // La última lista vista queda en esta pestaña (por cuenta): al volver a Lookup se dibuja al instante,
  // sin esqueleto, y se actualiza por detrás. Se borra al cerrar la pestaña.
  const cacheKey = userId ? `cl-history:${userId}` : null
  useLayoutEffect(() => {
    if (!cacheKey) return
    try {
      const raw = window.sessionStorage.getItem(cacheKey)
      if (!raw) return
      setJobs(JSON.parse(raw) as Job[])
      setLoading(false)
    } catch {
      /* sin almacenamiento o dato roto: se carga normal */
    }
  }, [cacheKey])

  useEffect(() => {
    if (!cacheKey || loading) return
    try {
      window.sessionStorage.setItem(cacheKey, JSON.stringify(jobs))
    } catch {
      /* sin almacenamiento */
    }
  }, [cacheKey, jobs, loading])

  useEffect(() => {
    if (!enabled) return
    const sb = supabase()
    let alive = true
    const load = async () => {
      const { data } = await sb
        .from(TABLE)
        .select(HISTORY_COLUMNS)
        .order('created_at', { ascending: false })
        .limit(HOME_HISTORY)
      if (!alive) return
      if (data) {
        const list = data as unknown as Job[]
        pendingRef.current = list.some((j) => !isFinal(j.status))
        setJobs(list)
      }
      setLoading(false)
    }
    void load()

    const channel = sb
      .channel('lookup-jobs-history')
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, () => {
        if (alive) void load()
      })
      .subscribe()

    const timer = window.setInterval(() => {
      if (pendingRef.current) void load()
    }, 5000)

    return () => {
      alive = false
      window.clearInterval(timer)
      void sb.removeChannel(channel)
    }
  }, [refreshKey, enabled])

  return { jobs, loading }
}

/** Enlace temporal (1 hora) a un PDF del bucket privado (principal o de apoyo). */
export async function pdfUrl(path: string | null): Promise<string | null> {
  if (!path) return null
  const { data, error } = await supabase().storage.from(BUCKET).createSignedUrl(path, 3600)
  if (error || !data) throw new Error(error?.message ?? 'Could not open the document')
  return data.signedUrl
}
