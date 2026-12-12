'use client'

import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { ArrowLeft, Eye, EyeOff, MailCheck } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { BrandMark } from '@/components/brand'
import { AutoHeight } from '@/components/history'
import { SiteFooter } from '@/components/site-footer'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'
import { requestPasswordReset, signIn, takeSessionEndedNotice, useSession } from '@/lib/auth'
import { isConfigured } from '@/lib/supabase'
import { isValidEmail } from '@/lib/validate'

const EASE = [0.2, 0.8, 0.2, 1] as const
// Cambio de vista dentro de la tarjeta: la que se va se desvanece, la que llega sube apenas.
const swap = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE } },
  exit: { opacity: 0, y: -6, transition: { duration: 0.16 } },
}
const RESEND_SECONDS = 60

function BackToSignIn({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-3.5" aria-hidden="true" />
      Back to sign in
    </button>
  )
}

const field =
  'h-11 w-full rounded-lg border border-input bg-background px-3.5 text-[0.95rem] outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary'

export default function Login() {
  const router = useRouter()
  const session = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  // Llegó aquí porque su sesión terminó sola (cerrada en otro lado o cuenta borrada).
  const [ended, setEnded] = useState(false)
  const [view, setView] = useState<'signin' | 'forgot' | 'sent'>('signin')
  // Segundos para poder pedir el enlace otra vez.
  const [wait, setWait] = useState(0)

  useEffect(() => {
    if (wait <= 0) return
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000)
    return () => window.clearTimeout(t)
  }, [wait])

  function go(next: 'signin' | 'forgot' | 'sent') {
    setError(null)
    setView(next)
  }

  async function sendLink(event: React.FormEvent) {
    event.preventDefault()
    if (!isValidEmail(email)) {
      setError('Enter the email of your account.')
      return
    }
    setSending(true)
    const failure = await requestPasswordReset(email.trim())
    setSending(false)
    if (failure) return setError(failure)
    setWait(RESEND_SECONDS)
    go('sent')
  }

  async function resend() {
    setSending(true)
    const failure = await requestPasswordReset(email.trim())
    setSending(false)
    setError(failure)
    if (!failure) setWait(RESEND_SECONDS)
  }

  useEffect(() => {
    if (takeSessionEndedNotice()) setEnded(true)
  }, [])

  const mustSetPassword = session.state === 'in' && session.mustSetPassword
  useEffect(() => {
    // Un enlace de invitación o de cambio de contraseña que cayó aquí va a su página.
    if (window.location.search.includes('token_hash=')) router.replace(`/set-password${window.location.search}`)
    else if (session.state === 'in') router.replace(mustSetPassword ? '/set-password' : '/')
  }, [session.state, mustSetPassword, router])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    if (!isValidEmail(email)) {
      setError('That email address doesn’t look right.')
      return
    }
    setSending(true)
    setError(await signIn(email.trim(), password))
    setSending(false)
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-dvh flex-col">
        <div aria-hidden="true" className="ruled pointer-events-none absolute inset-x-0 top-0 h-[70vh]" />
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>

        <div className="grid flex-1 place-items-center px-5 py-10">
          <motion.main
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
            className="relative w-full max-w-[25rem]"
          >
            <BrandMark className="size-10" />
            <h1 className="mt-6 font-display text-[2.5rem] leading-[1.05] font-medium tracking-tight">Clerk Lookup</h1>
            <p className="mt-2 text-[1.02rem] text-muted-foreground">From the news story to the case file.</p>

            {ended && (
              <motion.p
                role="status"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
                className="mt-6 rounded-lg border border-input bg-card/70 px-3.5 py-2.5 text-sm text-muted-foreground"
              >
                Your session ended. Sign in again to keep going.
              </motion.p>
            )}

            {/* Una sola tarjeta con tres vistas: entrar, pedir el enlace y "revisa tu correo". */}
            <div className="mt-8 rounded-xl border bg-card shadow-[0_24px_48px_-30px_rgba(20,26,51,0.5)]">
              <AutoHeight>
                <AnimatePresence mode="wait" initial={false}>
                  {view === 'signin' && (
                    <motion.form
                      key="signin"
                      onSubmit={submit}
                      noValidate
                      {...swap}
                      className="space-y-4 p-6"
                    >
                      <div>
                        <label htmlFor="email" className="mb-1.5 block text-sm font-medium">
                          Email
                        </label>
                        <input
                          id="email"
                          type="email"
                          autoComplete="username"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@company.com"
                          className={field}
                        />
                      </div>
                      <div>
                        <div className="mb-1.5 flex items-baseline justify-between gap-3">
                          <label htmlFor="password" className="text-sm font-medium">
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => go('forgot')}
                            className="text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            id="password"
                            type={show ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className={`${field} pr-11`}
                          />
                          <button
                            type="button"
                            onClick={() => setShow((v) => !v)}
                            aria-label={show ? 'Hide password' : 'Show password'}
                            className="absolute top-1 right-1 grid size-9 place-items-center rounded-md text-muted-foreground hover:text-foreground"
                          >
                            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                          </button>
                        </div>
                      </div>

                      {error && (
                        <p role="alert" className="text-sm text-destructive">
                          {error}
                        </p>
                      )}

                      <Button type="submit" disabled={sending} className="h-11 w-full rounded-lg text-[0.95rem]">
                        {sending ? 'Signing in…' : 'Sign in'}
                      </Button>
                    </motion.form>
                  )}

                  {view === 'forgot' && (
                    <motion.form key="forgot" onSubmit={sendLink} noValidate {...swap} className="space-y-4 p-6">
                      <div>
                        <h2 className="font-display text-[1.45rem] leading-tight font-medium tracking-tight">
                          Reset your password
                        </h2>
                        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                          Enter the email of your account. We’ll send you a link to choose a new password.
                        </p>
                      </div>
                      <div>
                        <label htmlFor="reset-email" className="mb-1.5 block text-sm font-medium">
                          Email
                        </label>
                        <input
                          id="reset-email"
                          type="email"
                          autoComplete="username"
                          autoFocus
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@company.com"
                          className={field}
                        />
                      </div>
                      {error && (
                        <p role="alert" className="text-sm text-destructive">
                          {error}
                        </p>
                      )}
                      <Button type="submit" disabled={sending} className="h-11 w-full rounded-lg text-[0.95rem]">
                        {sending ? 'Sending…' : 'Send reset link'}
                      </Button>
                      <BackToSignIn onClick={() => go('signin')} />
                    </motion.form>
                  )}

                  {view === 'sent' && (
                    <motion.div key="sent" {...swap} className="p-6">
                      <motion.span
                        initial={{ scale: 0.6, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 24, delay: 0.12 }}
                        className="grid size-11 place-items-center rounded-full bg-primary/10 text-primary"
                      >
                        <MailCheck className="size-5" aria-hidden="true" />
                      </motion.span>
                      <h2 className="mt-4 font-display text-[1.45rem] leading-tight font-medium tracking-tight">
                        Check your email
                      </h2>
                      <p role="status" className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                        If there’s an account for <span className="font-medium break-all text-foreground">{email.trim()}</span>, a
                        link to choose a new password is on its way. It works for 24 hours.
                      </p>
                      <p className="mt-4 text-sm text-muted-foreground">
                        Didn’t get it? Look in spam, or{' '}
                        {wait > 0 ? (
                          <span className="tabular-nums">send it again in {wait} s.</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void resend()}
                            disabled={sending}
                            className="font-medium text-primary underline-offset-4 hover:underline disabled:opacity-60"
                          >
                            {sending ? 'sending…' : 'send it again'}
                          </button>
                        )}
                      </p>
                      {error && (
                        <p role="alert" className="mt-3 text-sm text-destructive">
                          {error}
                        </p>
                      )}
                      <div className="mt-5">
                        <BackToSignIn onClick={() => go('signin')} />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </AutoHeight>
            </div>

            <p className="mt-5 text-sm text-muted-foreground">
              {isConfigured
                ? 'Accounts are created by the administrator. Ask them if you need one.'
                : 'Sign-in isn’t available: the site is missing its Supabase settings (NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY).'}
            </p>
          </motion.main>
        </div>

        <SiteFooter />
      </div>
    </MotionConfig>
  )
}
