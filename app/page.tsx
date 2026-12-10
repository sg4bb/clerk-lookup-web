'use client'

import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { AppShell, LOOKUP_RESET } from '@/components/app-shell'
import { CaptchaWindow } from '@/components/captcha-window'
import { CaseFile } from '@/components/case-file'
import { Docket, type PasteHandlers } from '@/components/docket'
import { AutoHeight, History } from '@/components/history'
import { LinkForm } from '@/components/link-form'
import { useSession, useSignedInGate } from '@/lib/auth'
import { createJob, useHistory, useJob } from '@/lib/jobs'
import { isFinal, type Job } from '@/lib/types'

// La búsqueda abierta se recuerda solo en esta pestaña (al recargar sigue ahí; otro día, Lookup arranca
// limpio). Una búsqueda todavía en curso sí se retoma aunque se cierre el navegador, para no perder su avance.
const ACTIVE_KEY = 'cl-active-job'
const RUNNING_KEY = 'cl-running-job'

function remember(store: 'session' | 'local', key: string, value: string | null) {
  try {
    const s = store === 'session' ? window.sessionStorage : window.localStorage
    if (value) s.setItem(key, value)
    else s.removeItem(key)
  } catch {
    /* sin almacenamiento */
  }
}

export default function Home() {
  const session = useSession()
  const [activeId, setActiveId] = useState<string | null>(null)
  // La fila recién creada y la tarjeta en pantalla: al seguir con el texto pegado se mantiene la
  // misma tarjeta, y la secuencia continúa en ella en vez de cerrarse y abrirse otra.
  const [seed, setSeed] = useState<Job | null>(null)
  const [viewKey, setViewKey] = useState<string | null>(null)
  // Mientras el cuadro del texto pegado se cierra, la ficha del resultado anterior se retira.
  const [handoff, setHandoff] = useState(false)
  // "Search with another story" (varios casos empatados): el campo del link, con su texto de ayuda propio.
  const linkInput = useRef<HTMLInputElement>(null)
  const [anotherStory, setAnotherStory] = useState(false)
  const [captchaOpen, setCaptchaOpen] = useState(true)
  const { job, missing } = useJob(session.state === 'in' ? activeId : null, seed)
  const running = Boolean(job && !isFinal(job.status))
  const { jobs, loading } = useHistory(`${activeId}:${job ? isFinal(job.status) : ''}`, session.state === 'in', session.state === 'in' ? session.userId : null)

  const ready = useSignedInGate(session)

  // Al recargar la página se retoma la búsqueda que estaba abierta. Si se llegó desde Past searches
  // (/?job=<id>), se abre esa y se limpia la dirección.
  useEffect(() => {
    const fromHistory = new URLSearchParams(window.location.search).get('job')
    if (fromHistory && /^[0-9a-f-]{36}$/i.test(fromHistory)) {
      setActiveId(fromHistory)
      setViewKey(fromHistory)
      remember('session', ACTIVE_KEY, fromHistory)
      window.history.replaceState(null, '', '/')
      return
    }
    try {
      // Quedaba el formato anterior (para siempre): se borra.
      window.localStorage.removeItem(ACTIVE_KEY)
      const saved = window.sessionStorage.getItem(ACTIVE_KEY) ?? window.localStorage.getItem(RUNNING_KEY)
      if (saved) setActiveId(saved)
    } catch {
      /* sin almacenamiento */
    }
  }, [])

  // Mientras la búsqueda abierta siga en curso, queda guardada también fuera de la pestaña.
  const runningId = job && !isFinal(job.status) ? job.id : null
  const settled = Boolean(job && isFinal(job.status))
  useEffect(() => {
    if (runningId) remember('local', RUNNING_KEY, runningId)
    else if (settled) remember('local', RUNNING_KEY, null)
  }, [runningId, settled])

  useEffect(() => {
    if (missing) select(null)
  }, [missing])

  // Cada vez que el portal pide verificación, la ventana vuelve a mostrarse.
  const awaiting = job?.status === 'awaiting_captcha'
  useEffect(() => {
    if (awaiting) setCaptchaOpen(true)
  }, [awaiting])

  function select(id: string | null, keepView = false) {
    setActiveId(id)
    if (!keepView) setViewKey(id)
    remember('session', ACTIVE_KEY, id)
  }

  // Cerrar la búsqueda terminada: la ficha se retira, la página sube y el cursor queda en el link.
  // También al tocar "Lookup" (o el logo) estando ya en Lookup.
  const closeRef = useRef<() => void>(() => {})
  closeRef.current = () => {
    if (!job || !isFinal(job.status)) return
    select(null)
    setAnotherStory(false)
    remember('local', RUNNING_KEY, null)
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
    window.setTimeout(() => linkInput.current?.focus({ preventScroll: true }), reduce ? 0 : 350)
  }
  useEffect(() => {
    const onReset = () => closeRef.current()
    window.addEventListener(LOOKUP_RESET, onReset)
    return () => window.removeEventListener(LOOKUP_RESET, onReset)
  }, [])

  async function start(url: string, text?: string) {
    const created = await createJob(url, text)
    setAnotherStory(false)
    setSeed(created)
    select(created.id)
  }

  // Texto pegado para la búsqueda en pantalla: sigue en la misma tarjeta (ver Docket).
  const paste: PasteHandlers | undefined = job
    ? {
        create: (text) => createJob(job.article_url, text),
        begin: () => setHandoff(true),
        finish: (created) => {
          setSeed(created)
          select(created.id, true)
          setHandoff(false)
        },
      }
    : undefined

  if (!ready || session.state !== 'in') return <div className="min-h-dvh" />

  return (
    <MotionConfig reducedMotion="user">
      <AppShell user={{ email: session.email, role: session.role, name: session.name }}>
        <main className="relative mx-auto w-full max-w-3xl flex-1 px-5 pb-20">

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1] }}
            className="pt-12 sm:pt-16"
          >
            <h1 className="font-display text-[2.6rem] leading-[1.04] font-medium tracking-tight text-balance sm:text-[3.5rem]">
              From the news story to the case file.
            </h1>
            <p className="mt-4 max-w-[58ch] text-[1.05rem] leading-relaxed text-muted-foreground">
              Paste the link to a news story about an arrest in Florida. The case is looked up at the Clerk of Courts of
              the county where it happened, and you get the arrest affidavit or incident report as a PDF.
            </p>
            <div className="mt-8">
              <LinkForm
                busy={running}
                onSubmit={start}
                inputRef={linkInput}
                placeholder={anotherStory ? 'Paste the link to another story about this arrest' : undefined}
              />
            </div>
          </motion.div>

          {/* Al cerrar o cambiar de caso, el alto se ajusta suave y lo de abajo sube sin salto. */}
          <AutoHeight>
            <AnimatePresence mode="wait">
              {job && (
                <motion.div
                  key={viewKey ?? job.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8, transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
                  transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
                  className="mt-4 space-y-5"
                >
                  <Docket job={job} onOpenCaptcha={() => setCaptchaOpen(true)} paste={paste} onClose={() => closeRef.current()} />
                  <AnimatePresence initial={false}>
                    {isFinal(job.status) && !handoff && (
                      <motion.div
                        key={job.id}
                        // Recorta solo al irse: abierta, la carpeta y sus sellos pueden salirse del borde.
                        style={{ overflow: 'visible' }}
                        exit={{ opacity: 0, height: 0, marginTop: 0, overflow: 'hidden' }}
                        transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
                      >
                        {/* "Search again" de una búsqueda hecha con texto pegado lo vuelve a mandar. */}
                        <CaseFile
                          job={job}
                          onRetry={(url) => void start(url, job.article_text?.trim() || undefined)}
                          onAnotherStory={() => {
                            setAnotherStory(true)
                            window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
                            linkInput.current?.focus({ preventScroll: true })
                          }}
                        />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}
            </AnimatePresence>
          </AutoHeight>

          {/* Las últimas búsquedas; todas, en /history. */}
          <div id="history" className="mt-14 scroll-mt-20">
            <History jobs={jobs} loading={loading} activeId={activeId} onSelect={select} />
          </div>
        </main>

        <CaptchaWindow job={job} open={captchaOpen} onOpenChange={setCaptchaOpen} />
      </AppShell>
    </MotionConfig>
  )
}
