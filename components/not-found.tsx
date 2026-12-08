'use client'

import { motion } from 'framer-motion'
import { CalendarClock, Landmark, MapPin, RotateCcw, SearchCheck, SearchX, SpellCheck } from 'lucide-react'
import { CaseRow } from '@/components/case-row'
import { Button } from '@/components/ui/button'
import type { Job } from '@/lib/types'

const WHY = [
  {
    icon: CalendarClock,
    title: 'Too recent',
    text: 'New cases can take a few days to reach the portal. Search again later.',
  },
  {
    icon: SpellCheck,
    title: 'Spelled differently',
    text: 'The court record may use another spelling, a middle name or a suffix.',
  },
  {
    icon: MapPin,
    title: 'Filed elsewhere',
    text: 'It may be in the county where the arrest happened, not where the story is from.',
  },
]

// Líneas de libro de registro dentro de las filas hundidas (--rule cambia con el tema).
const RULED = { backgroundImage: 'repeating-linear-gradient(0deg, transparent 0 23px, var(--rule) 23px 24px)' }
const SUNKEN = 'border bg-background/60 shadow-[inset_0_1px_3px_rgba(20,26,51,0.12)] dark:shadow-[inset_0_1px_3px_rgba(0,0,0,0.45)]'

function SectionHead({ children, aside }: { children: React.ReactNode; aside?: string }) {
  return (
    <div className="mt-5 mb-2.5 flex items-baseline justify-between gap-3 text-sm">
      <h3 className="font-medium text-muted-foreground">{children}</h3>
      {aside && <span className="text-xs text-muted-foreground">{aside}</span>}
    </div>
  )
}

const plural = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}es`}`

/**
 * "Ningún caso coincide": una hoja con relieve y el sello "No record", dónde se buscó (cada portal con los
 * casos revisados), el caso más cercano si lo hubo, por qué puede no aparecer y qué hacer.
 */
export function NotFoundCard({
  job,
  onRetry,
  onAnotherStory,
}: {
  job: Job
  onRetry: () => void
  onAnotherStory?: () => void
}) {
  const searched = job.people_searched ?? []
  const checked = searched.reduce((sum, person) => sum + (person.cases_checked || 0), 0)
  const closest = job.closest_case
  const reason = job.status_detail?.trim() || 'No case on the portal matches the article closely enough.'
  return (
    <motion.section
      initial={{ opacity: 0, y: 20, rotate: -0.8 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 170, damping: 20 }}
      className="relative rounded-2xl border bg-card p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_22px_40px_-26px_rgba(20,26,51,0.6)] sm:p-6"
    >
      <div className="flex items-start gap-3.5 sm:pr-32">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border bg-primary/10 text-primary">
          <SearchX className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[0.8rem] text-muted-foreground">Court record search</p>
            {/* En el celular el sello va arriba a la derecha del texto; desde sm, en la esquina de la hoja. */}
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0, scale: 1.9, rotate: -4 }}
              animate={{ opacity: 0.85, scale: 1, rotate: -6 }}
              transition={{ delay: 0.35, duration: 0.22, ease: [0.3, 0, 0.2, 1] }}
              className="shrink-0 rounded-[5px] border-2 border-current px-2 py-1 text-[0.68rem] leading-none font-bold tracking-[0.12em] whitespace-nowrap text-muted-foreground uppercase sm:absolute sm:top-6 sm:right-7 sm:border-[2.5px] sm:px-2.5 sm:text-[0.8rem] sm:tracking-[0.14em]"
            >
              No record
            </motion.div>
          </div>
          <h2 className="mt-0.5 font-display text-2xl leading-tight font-medium">No case matches this story</h2>
          <p className="mt-1.5 max-w-[60ch] text-[0.95rem] text-muted-foreground">{reason}</p>
          <p className="sr-only">Status: no record found.</p>
        </div>
      </div>

      {searched.length > 0 && (
        <>
          <SectionHead
            aside={`${plural(searched.length, 'search')} · ${checked} ${checked === 1 ? 'case' : 'cases'} checked`}
          >
            Where the search looked
          </SectionHead>
          <ul className="space-y-2">
            {searched.map((person, i) => (
              <li
                key={`${person.name}-${person.county ?? ''}-${i}`}
                className={`flex items-center gap-3.5 rounded-xl px-4 py-3 ${SUNKEN}`}
                style={RULED}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Landmark className="size-[1.1rem]" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{person.county ? `${person.county} portal` : 'Court portal'}</p>
                  <p className="truncate text-sm text-muted-foreground">{person.name}</p>
                </div>
                <p className="flex shrink-0 items-center gap-2">
                  <span className="font-display text-3xl leading-none tabular-nums">{person.cases_checked}</span>
                  <span className="text-[0.72rem] leading-tight text-muted-foreground">
                    {person.cases_checked === 1 ? 'case' : 'cases'}
                    <br />
                    checked
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </>
      )}

      {closest && (
        <>
          <SectionHead>{closest.wide ? 'Possible match found without date limits' : 'Closest case on the portal'}</SectionHead>
          <ul>
            <CaseRow row={closest} />
          </ul>
          <p className="mt-2.5 max-w-[64ch] text-sm text-muted-foreground">
            {closest.wide
              ? 'Same name and similar charges, but outside the story’s dates. Check when it was opened before using it in a request.'
              : 'Not enough to confirm it’s the same case. Check it on the portal before using it in a request.'}
          </p>
        </>
      )}

      <SectionHead>Why it may not show up</SectionHead>
      <ul className="grid gap-2.5 sm:grid-cols-3">
        {WHY.map(({ icon: Icon, title, text }) => (
          <li key={title} className="rounded-xl border bg-background/40 px-3.5 py-3">
            <span className="mb-2 grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
              <Icon className="size-[1.05rem]" aria-hidden="true" />
            </span>
            <p className="text-sm font-semibold">{title}</p>
            <p className="mt-0.5 text-[0.8rem] leading-snug text-muted-foreground">{text}</p>
          </li>
        ))}
      </ul>

      <div className="mt-5 flex flex-wrap gap-2 border-t border-dashed pt-4">
        <Button variant="outline" className="h-9 gap-2 px-3.5" onClick={onRetry}>
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Search again
        </Button>
        {onAnotherStory && (
          <Button variant="outline" className="h-9 gap-2 px-3.5" onClick={onAnotherStory}>
            <SearchCheck className="size-4" aria-hidden="true" />
            Search with another story
          </Button>
        )}
      </div>
    </motion.section>
  )
}
