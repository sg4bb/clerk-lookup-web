'use client'

import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { LogOut } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Brand } from '@/components/brand'
import { CaptchaWindow } from '@/components/captcha-window'
import { CaseFile } from '@/components/case-file'
import { Docket, type PasteHandlers } from '@/components/docket'
import { History } from '@/components/history'
import { LinkForm } from '@/components/link-form'
import { SiteFooter } from '@/components/site-footer'
import { ThemeToggle } from '@/components/theme-toggle'
import { signOut, useSession } from '@/lib/auth'
import { createJob, useHistory, useJob } from '@/lib/jobs'
import { isFinal, type Job } from '@/lib/types'

const ACTIVE_KEY = 'cl-active-job'

export default function Home() {
  const router = useRouter()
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
  const { jobs, loading } = useHistory(`${activeId}:${job ? isFinal(job.status) : ''}`, session.state === 'in')

  useEffect(() => {
    if (session.state === 'out') router.replace('/login')
  }, [session.state, router])

  // Al recargar la página se retoma la búsqueda que estaba abierta.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(ACTIVE_KEY)
      if (saved) setActiveId(saved)
    } catch {
      /* sin almacenamiento */
    }
  }, [])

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
    try {
      if (id) window.localStorage.setItem(ACTIVE_KEY, id)
      else window.localStorage.removeItem(ACTIVE_KEY)
    } catch {
      /* sin almacenamiento */
    }
  }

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

  if (session.state !== 'in') return <div className="min-h-dvh" />

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-dvh flex-col">
        <div aria-hidden="true" className="ruled pointer-events-none absolute inset-x-0 top-0 h-[26rem]" />

        <header className="relative mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-5">
          <Brand />
          <div className="flex items-center gap-1">
            <span className="mr-2 hidden items-center gap-2 text-sm text-muted-foreground sm:flex">
              <span className="max-w-56 truncate">{session.email}</span>
              {session.role === 'admin' && (
                <span className="rounded-full border border-primary/40 px-2 py-0.5 text-xs font-medium text-primary">
                  Admin
                </span>
              )}
            </span>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex h-9 items-center gap-2 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </header>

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

          <AnimatePresence mode="wait">
            {job && (
              <motion.div
                key={viewKey ?? job.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.12 } }}
                transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
                className="mt-4 space-y-5"
              >
                <Docket job={job} onOpenCaptcha={() => setCaptchaOpen(true)} paste={paste} />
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

          <div className="mt-14">
            <History jobs={jobs} loading={loading} activeId={activeId} onSelect={select} />
          </div>
        </main>

        <SiteFooter />

        <CaptchaWindow job={job} open={captchaOpen} onOpenChange={setCaptchaOpen} />
      </div>
    </MotionConfig>
  )
}
