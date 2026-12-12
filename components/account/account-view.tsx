'use client'

import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion'
import { Check, Eye, EyeOff, Lock, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import type { Role } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { setOwnPassword } from '@/lib/team'
import { NAME_MAX } from '@/lib/team-types'
import { cleanName, nameLength, PASSWORD_MIN, PASSWORD_TOO_LONG, passwordTooLong, typingName } from '@/lib/validate'
import { useTheme, type ThemeChoice } from '@/lib/theme'
import { cn } from '@/lib/utils'

const EASE = [0.2, 0.8, 0.2, 1] as const

const field =
  'h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary focus:ring-3 focus:ring-primary/20 disabled:opacity-70'

const primary =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-[background-color,opacity] hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-45'

// ---------------------------------------------------------------------------------------------

/** Una sección: título y explicación a la izquierda (arriba en el teléfono), el contenido a la derecha. */
function Section({
  title,
  description,
  index,
  children,
}: {
  title: string
  description: string
  index: number
  children: React.ReactNode
}) {
  const reduce = useReducedMotion()
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.5, ease: EASE, delay: reduce ? 0 : 0.08 + index * 0.07 }}
      className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t py-8 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-10"
    >
      <div className="min-w-0">
        <h2 className="font-display text-[1.35rem] leading-tight font-medium tracking-tight">{title}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <div className="min-w-0 rounded-2xl border bg-card p-5 shadow-[0_18px_50px_-32px_rgba(8,10,28,0.45)]">{children}</div>
    </motion.section>
  )
}

function Rule({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className={cn('flex items-center gap-2 transition-colors duration-300', ok ? 'text-seal' : 'text-muted-foreground')}>
      <span
        className={cn(
          'grid size-4 place-items-center rounded-full border transition-colors duration-300',
          ok ? 'border-seal bg-seal/15' : 'border-input',
        )}
      >
        <motion.span initial={false} animate={{ scale: ok ? 1 : 0, opacity: ok ? 1 : 0 }} transition={{ duration: 0.2 }}>
          <Check className="size-2.5" aria-hidden="true" />
        </motion.span>
      </span>
      {children}
    </li>
  )
}

function Problem({ text }: { text: string | null }) {
  return (
    <AnimatePresence initial={false}>
      {text && (
        <motion.p
          role="alert"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="text-sm text-destructive"
        >
          {text}
        </motion.p>
      )}
    </AnimatePresence>
  )
}

/** "Saved" que aparece junto al botón y se va solo. */
function Done({ show, children }: { show: boolean; children: React.ReactNode }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.span
          role="status"
          initial={{ opacity: 0, x: -4 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: EASE }}
          className="inline-flex items-center gap-1.5 text-sm text-seal"
        >
          <Check className="size-4" aria-hidden="true" />
          {children}
        </motion.span>
      )}
    </AnimatePresence>
  )
}

function useFlash() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!on) return
    const t = window.setTimeout(() => setOn(false), 3200)
    return () => window.clearTimeout(t)
  }, [on])
  return [on, () => setOn(true)] as const
}

// ---------------------------------------------------------------------------------------------
// Perfil

function initials(name: string, email: string) {
  const words = name.split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[words.length - 1][0]).toUpperCase()
  const base = (words[0] ?? email.split('@')[0]).replace(/[^a-z]/gi, '')
  return (base.slice(0, 2) || '?').toUpperCase()
}

function Profile({ email, name, role }: { email: string; name: string | null; role: Role | null }) {
  const id = useId()
  const [value, setValue] = useState(name ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, flash] = useFlash()
  const clean = cleanName(value)
  const changed = clean !== (name ?? '')

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!changed || saving) return
    setSaving(true)
    setError(null)
    const { error: saveError } = await supabase().auth.updateUser({ data: { full_name: clean } })
    setSaving(false)
    if (saveError) setError('Couldn’t save your name. Try again in a moment.')
    else {
      setValue(clean) // que el campo muestre el nombre tal como quedó guardado
      flash()
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-[0.95rem] font-semibold text-primary-foreground"
        >
          {initials(value, email)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{clean || email.split('@')[0]}</p>
          <p className="text-sm text-muted-foreground">{role === 'admin' ? 'Admin' : role === 'user' ? 'User' : ' '}</p>
        </div>
      </div>
      <div>
        <label htmlFor={`${id}-name`} className="text-xs text-muted-foreground">
          Name
        </label>
        <input
          id={`${id}-name`}
          type="text"
          autoComplete="name"
          value={value}
          onChange={(e) => setValue(typingName(e.target.value))}
          placeholder="How the team sees you"
          className={cn(field, 'mt-1.5')}
        />
        <p className="mt-1.5 flex justify-end text-xs text-muted-foreground tabular-nums" aria-live="polite">
          {nameLength(value)}/{NAME_MAX}
        </p>
      </div>
      <div>
        <label htmlFor={`${id}-email`} className="text-xs text-muted-foreground">
          Email
        </label>
        <div className="relative mt-1.5">
          <input id={`${id}-email`} type="email" value={email} readOnly className={cn(field, 'pr-9 text-muted-foreground')} />
          <Lock className="absolute top-1/2 right-3 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">Your email can’t be changed here.</p>
      </div>
      <Problem text={error} />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={!changed || saving} className={primary}>
          {saving ? 'Saving…' : 'Save name'}
        </button>
        <Done show={saved}>Saved</Done>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------------------------------------
// Contraseña

function Password({ email }: { email: string }) {
  const id = useId()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [show, setShow] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, flash] = useFlash()

  const longEnough = next.length >= PASSWORD_MIN
  const tooLong = passwordTooLong(next)
  const matches = repeat.length > 0 && next === repeat
  const different = next.length > 0 && next !== current
  const ready = current.length > 0 && longEnough && !tooLong && matches && different

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (saving) return
    if (!current) return setError('Enter your current password.')
    if (!longEnough) return setError('Use at least 8 characters.')
    if (tooLong) return setError(PASSWORD_TOO_LONG)
    if (!matches) return setError('The two new passwords don’t match.')
    if (!different) return setError('Choose a password different from your current one.')
    setSaving(true)
    setError(null)
    // 1) Que la actual sea la correcta.
    const check = await supabase().auth.signInWithPassword({ email, password: current })
    if (check.error) {
      setSaving(false)
      setError(
        check.error.status === 429 ? 'Too many tries. Wait a minute and try again.' : 'Your current password isn’t right.',
      )
      return
    }
    try {
      // 2) Guardar la nueva. Supabase cierra las sesiones de la cuenta (también esta)...
      await setOwnPassword(next)
      // 3) ...así que se entra de nuevo con la nueva, sin que la persona lo note.
      await supabase().auth.signInWithPassword({ email, password: next })
      setCurrent('')
      setNext('')
      setRepeat('')
      flash()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const type = show ? 'text' : 'password'
  return (
    <form onSubmit={save} noValidate className="space-y-4">
      <div>
        <label htmlFor={`${id}-current`} className="text-xs text-muted-foreground">
          Current password
        </label>
        <div className="relative mt-1.5">
          <input
            id={`${id}-current`}
            type={type}
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            className={cn(field, 'pr-11')}
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? 'Hide passwords' : 'Show passwords'}
            className="absolute top-0.5 right-0.5 grid size-9 place-items-center rounded-md text-muted-foreground hover:text-foreground"
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-next`} className="text-xs text-muted-foreground">
            New password
          </label>
          <input
            id={`${id}-next`}
            type={type}
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            className={cn(field, 'mt-1.5')}
          />
        </div>
        <div>
          <label htmlFor={`${id}-repeat`} className="text-xs text-muted-foreground">
            Repeat new password
          </label>
          <input
            id={`${id}-repeat`}
            type={type}
            autoComplete="new-password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            className={cn(field, 'mt-1.5')}
          />
        </div>
      </div>
      <ul className="space-y-1 text-sm" aria-label="Password rules">
        <Rule ok={longEnough && !tooLong}>{tooLong ? 'Too long: make it shorter' : 'At least 8 characters'}</Rule>
        <Rule ok={matches}>Both new passwords match</Rule>
        <Rule ok={different && current.length > 0}>Different from your current one</Rule>
      </ul>
      <Problem text={error} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={!ready || saving} className={primary}>
          {saving ? 'Changing…' : 'Change password'}
        </button>
        <Done show={saved}>Password changed</Done>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        You stay signed in here. Other devices will ask you to sign in again with the new password.
      </p>
    </form>
  )
}

// ---------------------------------------------------------------------------------------------
// Apariencia

const THEMES: { value: ThemeChoice; label: string; hint: string; icon: LucideIcon }[] = [
  { value: 'system', label: 'System', hint: 'Follows your device', icon: Monitor },
  { value: 'light', label: 'Light', hint: 'Always light', icon: Sun },
  { value: 'dark', label: 'Dark', hint: 'Always dark', icon: Moon },
]

/** Una ventanita con los colores del tema (System: mitad clara, mitad oscura). */
function Swatch({ value }: { value: ThemeChoice }) {
  const light = { bg: '#eef0f4', card: '#fafbfc', line: '#d5d9e3', accent: '#2f3cc0' }
  const dark = { bg: '#0e1226', card: '#161b36', line: '#2a3157', accent: '#8e99ff' }
  const pane = (c: typeof light) => (
    <div style={{ background: c.bg }} className="flex h-full flex-1 gap-1 p-1.5">
      <div style={{ background: c.card, borderColor: c.line }} className="w-3 rounded-[3px] border" />
      <div className="flex flex-1 flex-col gap-1">
        <div style={{ background: c.accent }} className="h-1.5 w-1/2 rounded-full" />
        <div style={{ background: c.card, borderColor: c.line }} className="flex-1 rounded-[3px] border" />
      </div>
    </div>
  )
  return (
    <div className="flex h-14 overflow-hidden rounded-lg border border-input">
      {value === 'dark' ? pane(dark) : value === 'light' ? pane(light) : (
        <>
          {pane(light)}
          {pane(dark)}
        </>
      )}
    </div>
  )
}

function Appearance() {
  const { choice, setChoice } = useTheme()
  return (
    <LayoutGroup id="account-theme">
      <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2 sm:gap-2.5">
        {THEMES.map(({ value, label, hint, icon: Icon }) => {
          const on = choice === value
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setChoice(value)}
              className={cn(
                'relative rounded-xl border p-2.5 text-left transition-colors duration-200',
                on ? 'border-primary/60' : 'border-input hover:bg-muted/50',
              )}
            >
              {on && (
                <motion.span
                  layoutId="account-theme-on"
                  transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                  className="absolute inset-0 rounded-xl bg-primary/10"
                />
              )}
              <span className="relative block">
                <Swatch value={value} />
              </span>
              <span className="relative mt-2.5 flex items-center gap-1.5 text-sm font-medium">
                <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                {label}
                <Check
                  className={cn('ml-auto size-4 text-primary transition-opacity duration-200', on ? 'opacity-100' : 'opacity-0')}
                  aria-hidden="true"
                />
              </span>
              <span className="relative mt-0.5 block text-xs text-muted-foreground">{hint}</span>
            </button>
          )
        })}
      </div>
    </LayoutGroup>
  )
}

// ---------------------------------------------------------------------------------------------

export function AccountView({ email, name, role }: { email: string; name: string | null; role: Role | null }) {
  const reduce = useReducedMotion()
  return (
    <main className="relative mx-auto w-full max-w-4xl flex-1 px-5 pb-20">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduce ? 0 : 0.55, ease: EASE }}
        className="pt-12 pb-8 sm:pt-16"
      >
        <h1 className="font-display text-[2.6rem] leading-[1.04] font-medium tracking-tight sm:text-[3.2rem]">
          Your account
        </h1>
        <p className="mt-3 max-w-[60ch] text-[1.02rem] leading-relaxed text-muted-foreground">
          Your name, your password and how Clerk Lookup looks for you.
        </p>
      </motion.div>

      <Section index={0} title="Profile" description="Your name is how the team sees you in Clerk Lookup.">
        <Profile email={email} name={name} role={role} />
      </Section>
      <Section index={1} title="Password" description="Change it whenever you like. You need your current one.">
        <Password email={email} />
      </Section>
      <Section index={2} title="Appearance" description="Only on this browser. You can also switch it from your account menu.">
        <Appearance />
      </Section>
    </main>
  )
}
