'use client'

import { MotionConfig, motion } from 'framer-motion'
import { ShieldAlert } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { AppShell } from '@/components/app-shell'
import { TeamView } from '@/components/team/team-view'
import { useSession } from '@/lib/auth'

export default function TeamPage() {
  const router = useRouter()
  const session = useSession()

  useEffect(() => {
    if (session.state === 'out') router.replace('/login')
  }, [session.state, router])

  if (session.state !== 'in') return <div className="min-h-dvh" />

  return (
    <MotionConfig reducedMotion="user">
      <AppShell user={{ email: session.email, role: session.role }}>
        {session.role === null ? (
          <div className="flex-1" />
        ) : session.role === 'admin' ? (
          <TeamView />
        ) : (
          <main className="mx-auto grid w-full max-w-md flex-1 place-items-center px-5 py-20">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
              className="text-center"
            >
              <ShieldAlert className="mx-auto size-7 text-muted-foreground" aria-hidden="true" />
              <h1 className="mt-3 font-display text-2xl font-medium">Only admins can see the team</h1>
              <p className="mt-2 text-sm text-muted-foreground">Ask an admin if you need someone added or changed.</p>
              <Link
                href="/"
                className="mt-5 inline-flex h-9 items-center rounded-lg border border-input px-3.5 text-sm font-medium transition-colors hover:bg-muted"
              >
                Back to Lookup
              </Link>
            </motion.div>
          </main>
        )}
      </AppShell>
    </MotionConfig>
  )
}
