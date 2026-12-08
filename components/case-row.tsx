'use client'

import { Check, Copy, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { plainDate } from '@/lib/format'
import type { ClosestCase } from '@/lib/types'
import { cn } from '@/lib/utils'

/** Un caso del portal que no alcanzó para elegirlo (empatado o el más cercano): número, de quién, tipo y
 * apertura, qué coincidió y qué no, % y copiar. */
export function CaseRow({ row: tied }: { row: ClosestCase }) {
  const [copied, setCopied] = useState(false)
  const score = Math.min(100, Math.max(0, tied.score))
  const about = [tied.defendant, tied.case_type, tied.filed_date ? `opened ${plainDate(tied.filed_date)}` : null]
    .filter(Boolean)
    .join(' · ')
  async function copy() {
    try {
      await navigator.clipboard.writeText(tied.case_number)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      /* sin permiso de portapapeles: el número sigue visible para copiarlo a mano */
    }
  }
  return (
    <li className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="case-number text-[1.05rem]">{tied.case_number}</span>
          {about && <span className="text-sm text-muted-foreground">{about}</span>}
        </p>
        {tied.checks.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {tied.checks.map((check, i) => (
              <li
                key={i}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs',
                  check.ok ? 'border-seal/35 text-seal' : 'border-destructive/35 text-destructive',
                )}
              >
                {check.ok ? (
                  <Check className="size-3" strokeWidth={2.6} aria-hidden="true" />
                ) : (
                  <X className="size-3" strokeWidth={2.6} aria-hidden="true" />
                )}
                <span className="sr-only">{check.ok ? 'Matches: ' : 'Doesn’t match: '}</span>
                {check.text}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-3 sm:w-28 sm:flex-col sm:items-end sm:gap-2">
        <div className="flex min-w-24 flex-1 flex-col gap-1.5 sm:w-full sm:flex-none">
          <p className="flex items-baseline gap-1.5 sm:justify-end">
            <span className="tabular font-semibold">{score}%</span>
            <span className="text-xs text-muted-foreground">match</span>
          </p>
          {/* Gris, como "el caso más cercano": ninguno alcanzó para elegirlo. */}
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-muted-foreground" style={{ width: `${score}%` }} />
          </div>
        </div>
        <Button variant="outline" className="h-8 gap-1.5 px-2.5 text-[0.8rem]" onClick={() => void copy()}>
          {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy'}
          <span className="sr-only"> case number {tied.case_number}</span>
        </Button>
      </div>
    </li>
  )
}
