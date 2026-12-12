'use client'

import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { Check, Eye, EyeOff, LinkIcon } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { BrandMark } from '@/components/brand'
import { SiteFooter } from '@/components/site-footer'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { useSession } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { setOwnPassword } from '@/lib/team'
import { cn } from '@/lib/utils'
import { PASSWORD_MIN, PASSWORD_TOO_LONG, passwordTooLong } from '@/lib/validate'

const EASE = [0.2, 0.8, 0.2, 1] as const

const field =
  'h-11 w-full rounded-lg border border-input bg-background px-3.5 pr-11 text-[0.95rem] outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary'

type LinkData = { tokenHash: string; type: 'invite' | 'recovery' }
type Phase = 'form' | 'expired' | 'signin' | 'done'

/**
 * Elegir contraseña: al aceptar una invitación o al usar un enlace de cambio (los dos llegan por
 * correo con ?token_hash=...&type=invite|recovery), o con sesión abierta si quedó una invitación sin
 * terminar. El enlace se usa recién al guardar: si un antivirus del correo abre la página antes, no
 * lo gasta.
 */
export default function SetPassword() {
  const router = useRouter()
  const session = useSession()
  const [link, setLink] = useState<LinkData | null | undefined>(undefined)
  const [verified, setVerified] = useState(false)
  const [phase, setPhase] = useState<Phase>('form')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const tokenHash = q.get('token_hash')
    const type = q.get('type')
    setLink(tokenHash && (type === 'invite' || type === 'recovery') ? { tokenHash, type } : null)
  }, [])

  // Sin enlace, esta página es solo para terminar una invitación con la sesión abierta.
  const withoutLink = link === null && !verified && phase === 'form'
  const pending = session.state === 'in' && session.mustSetPassword
  useEffect(() => {
    if (!withoutLink) return
    if (session.state === 'out') router.replace('/login')
    else if (session.state === 'in' && !pending) router.replace('/')
  }, [withoutLink, session.state, pending, router])

  const invite = link ? link.type === 'invite' : true
  const longEnough = password.length >= PASSWORD_MIN
  const tooLong = passwordTooLong(password)
  const matches = repeat.length > 0 && password === repeat
  const waiting = link === undefined || (withoutLink && !pending)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!longEnough) return setError('Use at least 8 characters.')
    if (tooLong) return setError(PASSWORD_TOO_LONG)
    if (!matches) return setError('The two passwords don’t match.')
    setSaving(true)
    setError(null)
    if (link && !verified) {
      const { error: linkError } = await supabase().auth.verifyOtp({ token_hash: link.tokenHash, type: link.type })
      if (linkError) {
        setSaving(false)
        setPhase('expired')
        return
      }
      setVerified(true)
      window.history.replaceState(null, '', '/set-password')
    }
    try {
      const { data: current } = await supabase().auth.getSession()
      const email = current.session?.user.email
      await setOwnPassword(password)
      // Al cambiar la contraseña, Supabase cierra las sesiones abiertas de la cuenta (también esta).
      // Se entra de nuevo con la contraseña recién elegida: la sesión nueva ya no trae el aviso de
      // "falta la contraseña".
      const { error: signInError } = email
        ? await supabase().auth.signInWithPassword({ email, password })
        : { error: new Error('No email in the session') }
      if (signInError) {
        await supabase().auth.signOut({ scope: 'local' })
        setPhase('signin')
        return
      }
      setPhase('done')
      window.setTimeout(() => router.replace('/'), 1500)
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-dvh flex-col">
        <div aria-hidden="true" className="ruled pointer-events-none absolute inset-x-0 top-0 h-[70vh]" />
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>

        <div className="grid flex-1 place-items-center px-5 py-10">
          {waiting ? (
            <div className="h-80" />
          ) : (
            <motion.main
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE }}
              className="relative w-full max-w-[25rem]"
            >
              <BrandMark className="size-10" />
              <AnimatePresence mode="wait" initial={false}>
                {phase === 'form' && (
                  <motion.div key="form" exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
                    <h1 className="mt-6 font-display text-[2.3rem] leading-[1.05] font-medium tracking-tight">
                      {invite ? 'Welcome to Clerk Lookup' : 'Set a new password'}
                    </h1>
                    <p className="mt-2 text-[1.02rem] text-muted-foreground">
                      {invite
                        ? 'Choose a password to finish setting up your account.'
                        : 'Choose a new password. Your old one stops working when you save.'}
                    </p>

                    <form
                      onSubmit={submit}
                      noValidate
                      className="mt-8 space-y-4 rounded-xl border bg-card p-6 shadow-[0_24px_48px_-30px_rgba(20,26,51,0.5)]"
                    >
                      <div>
                        <label htmlFor="password" className="mb-1.5 block text-sm font-medium">
                          New password
                        </label>
                        <div className="relative">
                          <input
                            id="password"
                            type={show ? 'text' : 'password'}
                            autoComplete="new-password"
                            autoFocus
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className={field}
                          />
                          <button
                            type="button"
                            onClick={() => setShow((v) => !v)}
                            aria-label={show ? 'Hide passwords' : 'Show passwords'}
                            className="absolute top-1 right-1 grid size-9 place-items-center rounded-md text-muted-foreground hover:text-foreground"
                          >
                            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label htmlFor="repeat" className="mb-1.5 block text-sm font-medium">
                          Repeat password
                        </label>
                        <input
                          id="repeat"
                          type={show ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={repeat}
                          onChange={(e) => setRepeat(e.target.value)}
                          className={field}
                        />
                      </div>

                      <ul className="space-y-1 text-sm" aria-label="Password rules">
                        <Rule ok={longEnough && !tooLong}>
                          {tooLong ? 'Too long: make it shorter' : 'At least 8 characters'}
                        </Rule>
                        <Rule ok={matches}>Both passwords match</Rule>
                      </ul>

                      <AnimatePresence initial={false}>
                        {error && (
                          <motion.p
                            role="alert"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="text-sm text-destructive"
                          >
                            {error}
                          </motion.p>
                        )}
                      </AnimatePresence>

                      <Button type="submit" disabled={saving} className="h-11 w-full rounded-lg text-[0.95rem]">
                        {saving ? 'Saving…' : invite ? 'Save and continue' : 'Save new password'}
                      </Button>
                    </form>
                  </motion.div>
                )}

                {phase === 'expired' && (
                  <motion.div
                    key="expired"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, ease: EASE }}
                  >
                    <h1 className="mt-6 font-display text-[2.1rem] leading-[1.08] font-medium tracking-tight">
                      This link no longer works
                    </h1>
                    <div className="mt-6 flex gap-3 rounded-xl border bg-card p-5">
                      <LinkIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        Links from these emails work once and for 24 hours. Ask an admin to send you a new one.
                      </p>
                    </div>
                    <Link
                      href="/login"
                      className="mt-5 inline-flex h-10 items-center rounded-lg border border-input px-4 text-sm font-medium transition-colors hover:bg-muted"
                    >
                      Go to sign in
                    </Link>
                  </motion.div>
                )}

                {phase === 'signin' && (
                  <motion.div
                    key="signin"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, ease: EASE }}
                  >
                    <h1 className="mt-6 font-display text-[2.1rem] leading-[1.08] font-medium tracking-tight">
                      Your password is saved
                    </h1>
                    <p className="mt-2 text-[1.02rem] text-muted-foreground">Sign in with your new password to keep going.</p>
                    <Link
                      href="/login"
                      className="mt-5 inline-flex h-10 items-center rounded-lg border border-input px-4 text-sm font-medium transition-colors hover:bg-muted"
                    >
                      Go to sign in
                    </Link>
                  </motion.div>
                )}

                {phase === 'done' && (
                  <motion.div
                    key="done"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, ease: EASE }}
                  >
                    <motion.span
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 24, delay: 0.1 }}
                      className="mt-6 grid size-11 place-items-center rounded-full bg-seal/15 text-seal"
                    >
                      <Check className="size-5" aria-hidden="true" />
                    </motion.span>
                    <h1 className="mt-4 font-display text-[2.1rem] leading-[1.08] font-medium tracking-tight">
                      You’re all set
                    </h1>
                    <p className="mt-2 text-[1.02rem] text-muted-foreground">Taking you to Clerk Lookup…</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.main>
          )}
        </div>

        <SiteFooter />
      </div>
    </MotionConfig>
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
