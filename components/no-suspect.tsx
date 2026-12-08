'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { SearchCheck } from 'lucide-react'
import { useId } from 'react'
import { Button } from '@/components/ui/button'
import { plainDate } from '@/lib/format'
import type { Job } from '@/lib/types'

/** Los nombres que leyó la IA y la nota no escribe así. Pedidos viejos (sin misread_names): del mensaje. */
function misreadNames(job: Job): string[] {
  const saved = job.extraction?.misread_names
  if (saved?.length) return saved
  const said = job.status_detail?.match(/The AI read the names? as (.+?), but the article/)
  return said ? said[1].split(' and ') : []
}

/** Foto de ficha sin rostro: la regla de estaturas detrás y la silueta en contorno. */
function Silhouette() {
  const w = 150
  const h = 176
  const marks = [22, 44, 66, 88, 110, 132, 154]
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="block h-auto w-[150px] rounded-lg border border-input" aria-hidden="true">
      <rect width={w} height={h} className="fill-muted" />
      {marks.map((y, i) => {
        const inches = 78 - 6 * i
        return (
          <g key={y}>
            <line x1="0" x2={w} y1={y} y2={y} className="stroke-input" strokeWidth="1" />
            <text x="5" y={y - 4} fontSize="8.5" className="fill-muted-foreground/70">
              {`${Math.floor(inches / 12)}'${inches % 12 || ''}`}
            </text>
          </g>
        )
      })}
      <path
        d="M75,35.2 c19.5,0 30,17.6 30,35.2 c0,15.84 -6,28.16 -15,35.2 c4.5,8.8 19.5,10.56 33,19.36 c12,8.8 18,22.88 18,51.04 L9,176 c0,-28.16 6,-42.24 18,-51.04 c13.5,-8.8 28.5,-10.56 33,-19.36 c-9,-7.04 -15,-19.36 -15,-35.2 c0,-17.6 10.5,-35.2 30,-35.2 z"
        className="fill-card stroke-muted-foreground"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <text x="75" y="76" textAnchor="middle" fontSize="30" className="fill-muted-foreground/80 font-display">
        ?
      </text>
    </svg>
  )
}

/** El sello: anillo doble con "NO NAME · IN THE STORY" alrededor y una ✖ al centro, con textura de tinta. */
function Stamp() {
  const id = useId().replace(/[^a-zA-Z0-9-]/g, '')
  return (
    <svg viewBox="0 0 120 120" className="size-[118px] text-destructive" aria-hidden="true">
      <defs>
        <path id={`ring-${id}`} d="M60,60 m-38,0 a38,38 0 1,1 76,0 a38,38 0 1,1 -76,0" />
        <filter id={`ink-${id}`}>
          <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="4" />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.9 1.22" />
          <feComposite in="SourceGraphic" operator="in" />
        </filter>
      </defs>
      <g filter={`url(#ink-${id})`} fill="none" stroke="currentColor">
        <circle cx="60" cy="60" r="56" strokeWidth="3.2" />
        <circle cx="60" cy="60" r="28" strokeWidth="1.6" />
        <text fontSize="11.5" fontWeight="700" letterSpacing="2.2" fill="currentColor" stroke="none">
          <textPath href={`#ring-${id}`}>NO NAME · IN THE STORY ·</textPath>
        </text>
        <path d="M47,47 L73,73 M73,47 L47,73" strokeWidth="6.5" strokeLinecap="round" />
      </g>
    </svg>
  )
}

/**
 * "La nota no nombra al arrestado": una ficha de arresto con la silueta en blanco y el sello ✖, el nombre
 * en blanco (o el que leyó la IA, tachado) y lo que sí se sacó de la nota. Para pegar la nota completa
 * está el aviso del paso 1 de la secuencia; aquí solo se menciona.
 */
export function NoSuspectCard({ job, onAnotherStory }: { job: Job; onAnotherStory?: () => void }) {
  const reduce = useReducedMotion()
  const x = job.extraction
  const misread = misreadNames(job)
  const pasted = Boolean(job.article_text?.trim())
  const rows: [string, string][] = []
  const incident = plainDate(x?.incident_date)
  if (incident) rows.push(['Incident date', incident])
  const arrest = plainDate(x?.arrest_date)
  if (arrest && arrest !== incident) rows.push(['Arrest date', arrest])
  if (x?.agency) rows.push(['Agency', x.agency])
  const county = x?.county?.trim().replace(/\s+county$/i, '')
  if (county) rows.push(['County', `${county} County${x?.state ? `, ${x.state}` : ''}`])
  const charges = x?.charges ?? []
  if (charges.length)
    rows.push(['Charges', charges.slice(0, 3).join('; ') + (charges.length > 3 ? ` (+${charges.length - 3} more)` : '')])

  const help = misread.length
    ? 'The AI read a name, but the story doesn’t spell it that way, so it can’t be searched safely. A story that spells the full name usually does.'
    : 'The court portal can only be searched by name, so a story without one can’t be matched to a case. A story that names the person usually does.' +
      (pasted ? '' : ' If the site showed only part of it, paste the full text above.')

  return (
    <motion.section
      initial={{ opacity: 0, y: 20, rotate: -0.8 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 170, damping: 20 }}
      className="overflow-hidden rounded-xl border border-input bg-card p-5 shadow-[0_18px_36px_-28px_rgba(20,26,51,0.55)] sm:p-6"
    >
      <h2 className="font-display text-xl leading-snug font-medium">The story doesn’t name the person arrested</h2>
      <p className="mt-1.5 max-w-[62ch] text-[0.95rem] text-muted-foreground">{help}</p>
      <p className="sr-only">Status: no name in the story.</p>

      <div className="mt-5 flex flex-col gap-5 rounded-xl border bg-background/60 p-4 sm:flex-row sm:gap-6">
        <div className="relative w-[150px] shrink-0">
          <Silhouette />
          {/* El sello cae como "Located": entra grande y girado, golpea y queda torcido a un lado. */}
          <motion.div
            className="absolute top-[3.9rem] -right-[2.9rem]"
            initial={{ opacity: 0, scale: 1.8, rotate: -4 }}
            animate={{ opacity: 0.92, scale: 1, rotate: -14 }}
            transition={{
              delay: 0.45,
              // Un resorte corto: golpea, se pasa un poco y vuelve (sin movimiento si se pidió reducirlo).
              scale: reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 17, delay: 0.45 },
              rotate: { duration: reduce ? 0 : 0.25, delay: 0.45 },
              opacity: { duration: reduce ? 0 : 0.12, delay: 0.45 },
            }}
          >
            <Stamp />
          </motion.div>
          <p
            aria-hidden="true"
            className="mt-2 flex justify-between text-[0.66rem] font-semibold tracking-[0.14em] text-muted-foreground/80"
          >
            <span>BOOKING</span>
            <span className="tracking-[0.3em]">— — — —</span>
          </p>
        </div>

        <dl className="flex min-w-0 flex-1 flex-col gap-3 sm:pl-11">
          <div>
            <dt className="text-xs text-muted-foreground">Name</dt>
            {misread.length ? (
              misread.map((name) => (
                <dd key={name} className="mt-0.5">
                  <span className="text-[0.95rem] line-through decoration-destructive decoration-2">{name}</span>
                  <span className="block text-xs text-destructive">
                    How the AI read it. The story doesn’t spell it that way.
                  </span>
                </dd>
              ))
            ) : (
              <dd className="mt-2.5 flex gap-2.5" aria-label="Not in the story">
                <span className="h-[1.5px] w-24 bg-input" />
                <span className="h-[1.5px] w-36 bg-input" />
              </dd>
            )}
          </div>
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 text-[0.95rem]">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {onAnotherStory && (
        <Button variant="outline" className="mt-5 h-9 gap-2 px-3.5" onClick={onAnotherStory}>
          <SearchCheck className="size-4" aria-hidden="true" />
          Search with another story
        </Button>
      )}
    </motion.section>
  )
}
