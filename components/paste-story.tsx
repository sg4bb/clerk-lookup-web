'use client'

import { ArrowDown, CalendarCheck, CalendarX, Check, ClipboardPaste, Globe, Heading, Keyboard } from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { JobLimitError } from '@/lib/jobs'
import { cn } from '@/lib/utils'

// Lo mismo que usa el worker: menos que esto no es el cuerpo de una nota, y más de esto no se lee.
export const MIN_STORY_CHARS = 400
export const MAX_STORY_CHARS = 15_000
// El cuadro crece con el texto entre estas alturas (px); pasado el máximo, se desplaza por dentro.
const BOX_MIN = 144
const BOX_MAX = 300

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
}
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December']

const DATE_FORMS = [
  /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/gi,
  /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g,
  /\b(\d{4})-(\d{2})-(\d{2})(?!\d)/g,
]

/** Primera fecha válida (no futura) de una línea; las mismas formas que reconoce el worker. */
function dateIn(line: string): Date | null {
  const today = new Date()
  const tries: [RegExp, (m: RegExpMatchArray) => [number, number, number]][] = [
    [/\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/gi,
      (m) => [Number(m[3]), MONTHS[m[1].slice(0, 3).toLowerCase()], Number(m[2])]],
    [/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (m) => [Number(m[3]), Number(m[1]), Number(m[2])]],
    [/\b(\d{4})-(\d{2})-(\d{2})(?!\d)/g, (m) => [Number(m[1]), Number(m[2]), Number(m[3])]],
  ]
  for (const [pattern, parts] of tries) {
    for (const m of line.matchAll(pattern)) {
      const [y, mo, d] = parts(m)
      const found = new Date(y, mo - 1, d)
      if (found.getFullYear() !== y || found.getMonth() !== mo - 1 || found.getDate() !== d) continue
      if (y >= 1990 && found <= today) return found
    }
  }
  return null
}

/** Lo que el worker va a tomar del texto: titular y fecha de publicación (ver extractor/fetch.py). */
export function storyDetails(text: string): { headline: boolean; published: string | null } {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  const first = lines[0] ?? ''
  // Como el worker: al menos tres palabras sin contar fechas ("CAMPS JASON RICARDO 11/08/2026" sirve).
  const withoutDates = DATE_FORMS.reduce((line, form) => line.replace(form, ' '), first)
  const words = withoutDates.match(/\p{L}{2,}/gu) ?? []
  const headline = lines.length > 1 && first.length <= 200 && words.length >= 3
  let best: { rank: number; date: Date } | null = null
  for (const line of lines.slice(0, 15)) {
    if (line.length > 120) continue
    const date = dateIn(line)
    if (!date) continue
    const rank = /\b(published|posted)\b/i.test(line) ? 0 : /\bupdated\b/i.test(line) ? 2 : 1
    if (!best || rank < best.rank) best = { rank, date }
  }
  const published = best
    ? `${MONTH_NAMES[best.date.getMonth()]} ${best.date.getDate()}, ${best.date.getFullYear()}`
    : null
  return { headline, published }
}

const COPY = {
  blocked: {
    title: 'Paste the story’s text instead',
    help: 'The news site wouldn’t let the search read it. Copy the story from your browser and the search picks up right here.',
  },
  partial: {
    title: 'Paste the full story',
    help: 'Copy the whole story from your browser. The search reads it again and continues from here.',
  },
}

const GUIDE = [
  { icon: Globe, text: 'Open the story' },
  { icon: Keyboard, text: 'Ctrl+A, then Ctrl+C' },
  { icon: ClipboardPaste, text: 'Paste it below' },
]

export function PasteStory({
  variant,
  received = false,
  onSubmit,
  onCancel,
}: {
  variant: 'blocked' | 'partial'
  // El pedido con el texto ya se creó: el botón lo confirma antes de que el cuadro se cierre.
  received?: boolean
  onSubmit: (text: string) => Promise<void>
  onCancel: () => void
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)
  const areaId = useId()
  const statusId = useId()
  const trimmed = text.trim()
  const length = trimmed.length
  const enough = length >= MIN_STORY_CHARS
  const details = length ? storyDetails(trimmed) : null
  const copy = COPY[variant]

  // Altura según el contenido, sin pasar del máximo (y sin que la persona lo estire a mano).
  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    const height = Math.min(BOX_MAX, Math.max(BOX_MIN, el.scrollHeight + 3))
    el.style.height = `${height}px`
    el.style.overflowY = el.scrollHeight + 3 > BOX_MAX ? 'auto' : 'hidden'
  }, [text])

  async function pasteFromClipboard() {
    try {
      const value = await navigator.clipboard.readText()
      if (value.trim()) {
        setText(value)
        setError(null)
      }
    } catch {
      setError('The browser blocked clipboard access. Click the box and press Ctrl+V.')
      area.current?.focus()
    }
  }

  async function submit() {
    if (!enough) {
      setError('That’s too short to be the whole story. Paste the full article.')
      area.current?.focus()
      return
    }
    if (sending) return
    setError(null)
    setSending(true)
    try {
      await onSubmit(trimmed.slice(0, MAX_STORY_CHARS))
    } catch (err) {
      setError(err instanceof JobLimitError ? err.message : 'Couldn’t continue the search. Check your connection and try again.')
      setSending(false)
    }
  }

  return (
    <div className="mt-3 rounded-xl border border-primary/30 bg-primary/[0.06] p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-[0.6rem] bg-primary/15 text-primary">
          <ClipboardPaste className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[0.95rem] font-semibold">{copy.title}</p>
          <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{copy.help}</p>
        </div>
      </div>

      <ol className="mt-3.5 mb-3 grid gap-2 sm:grid-cols-3">
        {GUIDE.map(({ icon: Icon, text: step }) => (
          <li
            key={step}
            className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-2 text-xs whitespace-nowrap text-muted-foreground"
          >
            <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
            {step}
          </li>
        ))}
      </ol>

      <div className="relative">
        <label htmlFor={areaId} className="sr-only">
          Story text
        </label>
        <textarea
          id={areaId}
          ref={area}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            if (error) setError(null)
          }}
          spellCheck={false}
          aria-invalid={Boolean(error)}
          aria-describedby={statusId}
          className={cn(
            'block w-full resize-none rounded-[0.6rem] border-[1.5px] bg-background px-3.5 py-3 text-sm leading-relaxed outline-none transition-colors',
            length ? 'border-solid border-primary' : 'border-dashed border-input',
            'focus-visible:border-primary',
            error && 'border-destructive focus-visible:border-destructive',
          )}
        />
        {!length && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2.5">
            <ClipboardPaste className="size-6 text-muted-foreground/80" strokeWidth={1.6} aria-hidden="true" />
            <Button
              type="button"
              variant="outline"
              onClick={() => void pasteFromClipboard()}
              className="pointer-events-auto h-8 gap-1.5 px-3 text-sm"
            >
              <ClipboardPaste className="size-3.5" aria-hidden="true" />
              Paste from clipboard
            </Button>
            <span className="text-xs text-muted-foreground">or click here and press Ctrl+V</span>
          </div>
        )}
      </div>

      <div className="mt-3 h-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
        <div
          className={cn('h-full rounded-full transition-[width,background-color] duration-300', enough ? 'bg-seal' : 'bg-primary')}
          style={{ width: `${Math.min(100, Math.round((length / MIN_STORY_CHARS) * 100))}%` }}
        />
      </div>
      <p
        id={statusId}
        role={error ? 'alert' : undefined}
        aria-live="polite"
        className={cn(
          'mt-1.5 flex items-center gap-1.5 text-xs',
          error ? 'text-destructive' : enough ? 'text-seal' : 'text-muted-foreground',
        )}
      >
        {error ? (
          error
        ) : !length ? (
          `The story needs at least ${MIN_STORY_CHARS} characters.`
        ) : enough ? (
          <>
            <Check className="size-3.5" strokeWidth={2.6} aria-hidden="true" />
            {length.toLocaleString('en-US')} characters, enough to read
            {length > MAX_STORY_CHARS && ` (only the first ${MAX_STORY_CHARS.toLocaleString('en-US')} are read)`}
          </>
        ) : (
          `${length.toLocaleString('en-US')} of at least ${MIN_STORY_CHARS} characters`
        )}
      </p>

      {details && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-input px-2.5 py-1 text-xs text-muted-foreground">
            <Heading className="size-3.5" aria-hidden="true" />
            {details.headline ? 'Headline found' : 'No headline: the search reads the story without one'}
          </span>
          {details.published ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-seal/40 px-2.5 py-1 text-xs text-seal">
              <CalendarCheck className="size-3.5" aria-hidden="true" />
              Published {details.published}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 px-2.5 py-1 text-xs text-amber-700 dark:text-amber-300">
              <CalendarX className="size-3.5" aria-hidden="true" />
              No date found. Include the line with the date if you can
            </span>
          )}
        </div>
      )}

      {/* En pantallas angostas los botones se apilan (el principal arriba) y no se salen del recuadro. */}
      <div className="mt-3.5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={sending} className="h-9 px-3.5">
          Cancel
        </Button>
        <Button
          type="button"
          onClick={() => void submit()}
          disabled={sending}
          aria-live="polite"
          className={cn(
            'h-9 gap-2 px-3.5 transition-colors duration-300 disabled:opacity-100',
            !enough && !sending && 'opacity-60',
            received && 'bg-seal text-background',
          )}
        >
          {received ? (
            <Check className="size-4" strokeWidth={2.6} aria-hidden="true" />
          ) : sending ? (
            <span className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />
          ) : (
            <ArrowDown className="size-3.5" aria-hidden="true" />
          )}
          {received ? 'Text received' : sending ? 'Sending your text…' : 'Continue with this text'}
        </Button>
      </div>
    </div>
  )
}
