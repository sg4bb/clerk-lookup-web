'use client'

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, ChevronDown, ClipboardCheck, ClipboardPaste, Clock, ExternalLink, FileSearch, Minus, ShieldCheck, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { PasteStory } from '@/components/paste-story'
import { clock, displayTitle, host, personName, plainDate, uniqueNames } from '@/lib/format'
import { missingStep } from '@/lib/missing'
import { STAGES, failedStage, stageIndex, useStageTimes } from '@/lib/stages'
import { isFinal, type Job, type JobStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

const LABELS = [
  { todo: 'Read the article', doing: 'Reading the article', done: 'Article read' },
  { todo: 'Extract the details', doing: 'Extracting the details', done: 'Details extracted' },
  { todo: 'Search the county court portal', doing: 'Searching the county court portal', done: 'Case located' },
  { todo: 'Download the document', doing: 'Downloading the document', done: 'Document downloaded' },
]

// missing: el caso está pero el documento no (sin PDF por un motivo conocido): no es un error.
// waiting: el paso 1 espera el texto que la persona va a pegar.
type RowState = 'todo' | 'doing' | 'done' | 'failed' | 'missing' | 'waiting'

function Marker({ state }: { state: RowState }) {
  if (state === 'done')
    return (
      <motion.span
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 520, damping: 22 }}
        className="grid size-5 place-items-center rounded-full bg-primary text-primary-foreground"
      >
        <Check className="size-3" strokeWidth={3} aria-hidden="true" />
      </motion.span>
    )
  if (state === 'waiting')
    return (
      <span className="grid size-5 place-items-center rounded-full border-[1.5px] border-primary bg-background text-primary">
        <ClipboardPaste className="size-[0.7rem]" strokeWidth={2.4} aria-hidden="true" />
      </span>
    )
  if (state === 'missing')
    return (
      <span className="grid size-5 place-items-center rounded-full border-[1.5px] border-muted-foreground text-muted-foreground">
        <Minus className="size-3" strokeWidth={3} aria-hidden="true" />
      </span>
    )
  if (state === 'failed')
    return (
      <span className="grid size-5 place-items-center rounded-full bg-destructive text-white dark:text-background">
        <X className="size-3" strokeWidth={3} aria-hidden="true" />
      </span>
    )
  if (state === 'doing')
    return (
      <span className="relative grid size-5 place-items-center">
        <span className="absolute size-5 rounded-full bg-primary/25 motion-safe:animate-ping" />
        <span className="size-2.5 rounded-full bg-primary" />
      </span>
    )
  return <span className="mx-auto block size-2 rounded-full border border-input" />
}

// Cargos visibles antes de "+N more". Una nota con 16 arrestados trajo más de 60 (Lafayette, 29/10/2026).
const CHARGES_SHOWN = 4

function Charges({ charges }: { charges: string[] }) {
  const [open, setOpen] = useState(false)
  // El modelo repite el mismo cargo (uno por persona o por conteo): se muestra una vez.
  const seen = new Set<string>()
  const unique = charges
    .map((c) => c.trim())
    .filter((c) => {
      const key = c.toLowerCase().replace(/\s+/g, ' ')
      if (!c || seen.has(key)) return false
      seen.add(key)
      return true
    })
  // "+1 more" no ahorra nada: con uno de sobra se muestran todos.
  const extra = unique.length > CHARGES_SHOWN + 1 ? unique.length - CHARGES_SHOWN : 0
  const first = extra ? unique.slice(0, CHARGES_SHOWN) : unique
  const rest = extra ? unique.slice(CHARGES_SHOWN) : []
  const reduce = useReducedMotion()
  return (
    <>
      {first.join('; ')}
      {/* El botón queda junto a los primeros cargos y no salta al abrir ni al cerrar. */}
      {extra > 0 && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="ml-1.5 inline-flex items-center gap-0.5 rounded-sm font-medium whitespace-nowrap text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {open ? 'Show fewer' : `+${extra} more`}
          <ChevronDown
            className={cn('size-3.5 transition-transform duration-200 motion-reduce:transition-none', open && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
      )}
      {/* El resto se despliega debajo, con la altura animada (sin animación si el sistema pide menos movimiento). */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.span
            key="rest"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.28, ease: [0.2, 0.8, 0.2, 1] }}
            className="block overflow-hidden"
          >
            <span className="block pt-1">{rest.join('; ')}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </>
  )
}

function Facts({ job }: { job: Job }) {
  const x = job.extraction
  if (!x) return null
  const person = x.people?.[0]
  const name = personName(x)
  const searched = job.people_searched ?? []
  const rows: [string, ReactNode][] = []
  // Si el worker buscó a varios arrestados, se nombran todos (el resultado dice con cuál salió).
  const names = uniqueNames(searched)
  if (names.length > 1) rows.push(['People', names.join(', ')])
  else if (name) rows.push(['Person', person?.age ? `${name}, ${person.age}` : name])
  const date = plainDate(x.incident_date)
  if (date) rows.push(['Incident date', date])
  // Cuando la nota solo dice cuándo lo arrestaron (p. ej. "wanted man"), esa es la fecha con la que se buscó.
  const arrest = plainDate(x.arrest_date)
  if (arrest && arrest !== date) rows.push(['Arrest date', arrest])
  // Notas de condena: muchas veces la única fecha, y con ella se buscó.
  const court = (x.court_dates ?? []).map(plainDate).filter((d): d is string => !!d)
  if (court.length) rows.push([court.length > 1 ? 'Court dates' : 'Court date', court.join(', ')])
  if (x.agency) rows.push(['Agency', x.agency])
  // El modelo a veces escribe "Madison County": sin repetir "County".
  const county = x.county?.trim().replace(/\s+county$/i, '')
  if (county) rows.push(['County', `${county} County${x.state ? `, ${x.state}` : ''}`])
  if (x.charges?.length) rows.push(['Charges', <Charges charges={x.charges} />])
  if (!rows.length) return null
  return (
    <motion.dl
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
      className="overflow-hidden"
    >
      <div className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-md border bg-background/60 px-3.5 py-3 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
      </div>
    </motion.dl>
  )
}

// Si nadie toma el pedido en este tiempo, el worker probablemente no está corriendo.
const QUEUE_PATIENCE_MS = 45_000

function useStuckInQueue(job: Job): boolean {
  const [now, setNow] = useState(() => Date.now())
  const pending = job.status === 'pending'
  useEffect(() => {
    if (!pending) return
    const timer = window.setInterval(() => setNow(Date.now()), 5000)
    return () => window.clearInterval(timer)
  }, [pending])
  return pending && now - new Date(job.created_at).getTime() > QUEUE_PATIENCE_MS
}

// Cuánto puede tardar cada paso antes de avisar que va lento, y por qué suele ser.
// La verificación no está: ahí la espera depende de la persona.
const SLOW_STEP: Partial<Record<JobStatus, { afterMs: number; text: string }>> = {
  fetching: { afterMs: 60_000, text: 'The news site is slow to respond.' },
  extracting: { afterMs: 45_000, text: 'The AI models are taking longer than usual.' },
  searching: { afterMs: 150_000, text: 'The court portal is responding slowly.' },
  downloading: { afterMs: 90_000, text: 'The court portal is responding slowly.' },
}

/** Texto a mostrar si el paso actual lleva más de lo normal (cuenta desde que empezó ese paso). */
function useSlowStep(job: Job): string | null {
  const rule = SLOW_STEP[job.status]
  const [since, setSince] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    setSince(Date.now())
    setNow(Date.now())
  }, [job.id, job.status])
  useEffect(() => {
    if (!rule) return
    const timer = window.setInterval(() => setNow(Date.now()), 5000)
    return () => window.clearInterval(timer)
  }, [rule])
  return rule && now - since > rule.afterMs ? rule.text : null
}

// Con estos resultados puede que el sitio haya mostrado solo parte de la nota: pegar el texto completo ayuda.
const PARTIAL_READ: JobStatus[] = ['no_suspect', 'unknown_location']

/** Seguir la búsqueda con el texto pegado: crear el pedido, avisar que empieza el cambio (la página
 * retira la ficha del resultado) y pasar al pedido nuevo cuando el cuadro ya se cerró. */
export interface PasteHandlers {
  create: (text: string) => Promise<Job>
  begin: () => void
  finish: (created: Job) => void
}

const pause = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

export function Docket({
  job,
  onOpenCaptcha,
  paste,
  onClose,
}: {
  job: Job
  onOpenCaptcha: () => void
  // Cierra la búsqueda terminada y deja Lookup limpio (sigue en Past searches).
  onClose?: () => void
  // Sigue la búsqueda con el texto que pegó la persona (un pedido nuevo con el mismo link).
  paste?: PasteHandlers
}) {
  const times = useStageTimes(job)
  const pasted = Boolean(job.article_text?.trim())
  // Con el texto pegado no hay sitio que esperar: el paso 1 ya está en marcha desde la cola.
  const current = job.status === 'pending' && pasted ? 0 : stageIndex(job.status)
  const done = isFinal(job.status)
  const reduce = useReducedMotion()
  const failedAt = done ? failedStage(job, times) : -1
  const stuck = useStuckInQueue(job)
  const slow = useSlowStep(job)
  // No se pudo leer: el cuadro para pegar se abre solo, debajo del paso 1.
  const blocked = Boolean(paste) && job.status === 'unreadable'
  // Se leyó pero quizá a medias: un aviso discreto que abre el mismo cuadro.
  const partial = Boolean(paste) && PARTIAL_READ.includes(job.status) && !pasted
  const [pasteOpen, setPasteOpen] = useState(blocked)
  // received: el pedido con el texto ya está creado (el botón lo confirma);
  // closing: el cuadro se está cerrando antes de que la secuencia siga.
  const [received, setReceived] = useState(false)
  const [closing, setClosing] = useState(false)
  useEffect(() => {
    setPasteOpen(job.status === 'unreadable')
    setReceived(false)
    setClosing(false)
  }, [job.id, job.status])
  const waiting = partial && (pasteOpen || closing)

  // Al continuar, en orden: se crea el pedido, el botón confirma, el cuadro se pliega (y la ficha de
  // abajo se va) y recién entonces la secuencia pasa al pedido nuevo, con el paso 1 en marcha.
  async function submitText(text: string) {
    if (!paste) return
    const created = await paste.create(text)
    setReceived(true)
    await pause(reduce ? 0 : 550)
    setClosing(true)
    setPasteOpen(false)
    paste.begin()
    await pause(reduce ? 0 : 520)
    paste.finish(created)
  }

  const title = displayTitle(job.article_title) || (done ? host(job.article_url) : 'Search in progress')

  function stateOf(i: number): RowState {
    // Esperando el texto completo: el paso 1 queda a la espera y los siguientes, por hacer.
    if (waiting) return i === 0 ? 'waiting' : 'todo'
    if (done) {
      if (failedAt === -1) return 'done'
      if (i < failedAt) return 'done'
      if (i === failedAt) return job.status === 'no_document' || job.status === 'manual_search' ? 'missing' : 'failed'
      return 'todo'
    }
    if (i < current) return 'done'
    return i === current ? 'doing' : 'todo'
  }

  return (
    <section aria-label="Search progress" className="rounded-xl border bg-card">
      <header className="flex items-start justify-between gap-4 border-b px-5 py-4">
        <div className="min-w-0">
          {/* Corto y a lo sumo 3 líneas: un título enorme (Facebook) no descuadra la tarjeta. */}
          {/* El título cambia con un fundido (p. ej. del sitio al titular de la nota pegada). */}
          <AnimatePresence mode="wait" initial={false}>
            <motion.h2
              key={title}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.22 }}
              title={job.article_title ?? undefined}
              className="line-clamp-3 font-display text-xl leading-snug font-medium text-balance break-words"
            >
              {title}
            </motion.h2>
          </AnimatePresence>
          <a
            href={job.article_url}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-flex max-w-full items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <span className="truncate">{host(job.article_url)}</span>
            <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
          </a>
        </div>
        {job.status === 'pending' && !pasted && (
          <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">Queued</span>
        )}
        <AnimatePresence initial={false}>
          {done && onClose && (
            <motion.button
              type="button"
              onClick={onClose}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.25 }}
              aria-label="Close this search"
              title="Close this search"
              className="-mt-1 -mr-2 grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-4" aria-hidden="true" />
            </motion.button>
          )}
        </AnimatePresence>
      </header>

      <AnimatePresence initial={false}>
        {stuck && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-start gap-2.5 overflow-hidden border-b bg-muted/50 px-5 py-3 text-sm text-muted-foreground"
          >
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              The search hasn’t started yet. It begins as soon as the search service is running, so you can leave this
              page open.
            </span>
          </motion.p>
        )}
      </AnimatePresence>

      <ol className="px-5 py-2" aria-live="polite">
        {STAGES.map((stage, i) => {
          const state = stateOf(i)
          const label = LABELS[i]
          const time = times[stage]
          const waitingForPerson = i === 2 && job.status === 'awaiting_captcha'
          return (
            <li key={stage} className="relative grid grid-cols-[1.25rem_1fr] gap-x-3 py-3 sm:grid-cols-[4.25rem_1.25rem_1fr]">
              {i < STAGES.length - 1 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute top-9 bottom-[-0.75rem] left-[0.6rem] w-px sm:left-[5.6rem] transition-colors duration-500',
                    state === 'done' ? 'bg-primary/50' : 'bg-border',
                  )}
                />
              )}
              <time className="tabular hidden pt-0.5 text-right text-xs text-muted-foreground sm:block">
                {time && state !== 'todo' ? clock(time) : ''}
              </time>
              <span className="flex h-5 items-center justify-center">
                {/* Un fundido corto entre un estado y otro (la cruz roja pasa al punto en marcha, etc.). */}
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={state}
                    initial={{ opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.6 }}
                    transition={{ duration: reduce ? 0 : 0.16 }}
                    className="flex"
                  >
                    <Marker state={state} />
                  </motion.span>
                </AnimatePresence>
              </span>
              <div className="min-w-0">
                <p
                  className={cn(
                    'text-[0.95rem] leading-5',
                    state === 'todo' && 'text-muted-foreground',
                    state === 'done' && 'font-medium',
                    state === 'failed' && 'font-medium text-destructive',
                    state === 'missing' && 'font-medium',
                    state === 'waiting' && 'font-medium text-primary',
                  )}
                >
                  {state === 'doing' ? (
                    <span className="shimmer font-medium">
                      {waitingForPerson ? 'Needs your verification' : i === 0 && pasted ? 'Reading your text…' : `${label.doing}…`}
                    </span>
                  ) : state === 'waiting' ? (
                    'Waiting for the story’s text'
                  ) : state === 'failed' && i === 0 && job.status === 'unreadable' ? (
                    'Couldn’t read the article'
                  ) : state === 'done' ? (
                    label.done
                  ) : state === 'missing' ? (
                    missingStep(job)
                  ) : (
                    label.todo
                  )}
                </p>

                <AnimatePresence initial={false}>
                  {state === 'doing' && slow && (
                    <motion.p
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="flex items-start gap-2 overflow-hidden pt-1.5 text-sm text-muted-foreground"
                    >
                      <Clock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                      <span>{slow} The search keeps going on its own, so there’s no need to refresh.</span>
                    </motion.p>
                  )}
                </AnimatePresence>
                {i === 0 && state === 'done' && pasted && (
                  <motion.span
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: reduce ? 0 : 0.35, ease: [0.2, 0.8, 0.2, 1] }}
                    className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-input px-2.5 py-0.5 text-xs text-muted-foreground"
                  >
                    <ClipboardCheck className="size-3.5" aria-hidden="true" />
                    From your pasted text
                  </motion.span>
                )}
                <AnimatePresence initial={false}>
                  {i === 0 && state === 'failed' && blocked && !closing && (
                    <motion.p
                      key="why"
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: reduce ? 0 : 0.4, ease: [0.2, 0.8, 0.2, 1] }}
                      className="overflow-hidden pt-1 text-sm text-muted-foreground"
                    >
                      {job.status_detail?.trim() || 'Check that the link opens the news story in your browser.'}
                    </motion.p>
                  )}
                </AnimatePresence>
                {i === 0 && (blocked || partial) && paste && (
                  <PasteSlot
                    open={pasteOpen}
                    closing={closing}
                    received={received}
                    variant={blocked ? 'blocked' : 'partial'}
                    onOpen={() => setPasteOpen(true)}
                    onClose={() => setPasteOpen(false)}
                    onSubmit={submitText}
                  />
                )}
                {i === 1 && state !== 'todo' && <Facts job={job} />}
                {i === 2 && state === 'done' && job.case_number && (
                  <p className="case-number mt-1 text-sm text-muted-foreground">{job.case_number}</p>
                )}
                {i === 3 && state === 'done' && job.document_name && (
                  <p className="mt-1 text-sm text-muted-foreground">{job.document_name}</p>
                )}

                <AnimatePresence initial={false}>
                  {waitingForPerson && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-primary/30 bg-primary/[0.06] px-3.5 py-3 text-sm">
                        <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          The portal needs to confirm a person is here. Complete the check in the verification window.
                        </span>
                        <button
                          type="button"
                          onClick={onOpenCaptcha}
                          className="font-medium text-primary underline-offset-4 hover:underline"
                        >
                          Show window
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** El cuadro para pegar bajo el paso 1, o el enlace para abrirlo cuando está cerrado. */
function PasteSlot({
  open,
  closing,
  received,
  variant,
  onOpen,
  onClose,
  onSubmit,
}: {
  open: boolean
  closing: boolean
  received: boolean
  variant: 'blocked' | 'partial'
  onOpen: () => void
  onClose: () => void
  onSubmit: (text: string) => Promise<void>
}) {
  const reduce = useReducedMotion()
  const motionProps = {
    initial: { opacity: 0, height: 0 },
    animate: { opacity: 1, height: 'auto' },
    // Al cerrarse se pliega y se desvanece a la vez, con un leve hundimiento.
    exit: { opacity: 0, height: 0, scale: 0.985 },
    transition: { duration: reduce ? 0 : 0.45, ease: [0.2, 0.8, 0.2, 1] as const },
    className: 'origin-top overflow-hidden',
  }
  return (
    <AnimatePresence initial={false} mode="wait">
      {open ? (
        <motion.div key="box" {...motionProps}>
          <PasteStory variant={variant} received={received} onSubmit={onSubmit} onCancel={onClose} />
        </motion.div>
      ) : closing ? null : variant === 'partial' ? (
        <motion.div key="hint" {...motionProps}>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-amber-400/30 bg-amber-400/[0.07] px-3 py-2 text-sm">
            <FileSearch className="size-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
            <span className="min-w-0 flex-1">The site may have shown only part of the story.</span>
            <button
              type="button"
              onClick={onOpen}
              className="inline-flex items-center gap-1.5 rounded-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <ClipboardPaste className="size-3.5" aria-hidden="true" />
              Paste the full text
            </button>
          </div>
        </motion.div>
      ) : (
        <motion.div key="reopen" {...motionProps}>
          <button
            type="button"
            onClick={onOpen}
            className="mt-2 inline-flex items-center gap-1.5 rounded-sm text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <ClipboardPaste className="size-3.5" aria-hidden="true" />
            Paste the story’s text
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
