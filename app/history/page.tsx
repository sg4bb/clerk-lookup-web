'use client'

import { MotionConfig } from 'framer-motion'
import { AppShell } from '@/components/app-shell'
import { HistoryView } from '@/components/history-view'
import { useSession, useSignedInGate } from '@/lib/auth'

export default function HistoryPage() {
  const session = useSession()
  const ready = useSignedInGate(session)
  if (!ready || session.state !== 'in') return <div className="min-h-dvh" />

  return (
    <MotionConfig reducedMotion="user">
      <AppShell user={{ email: session.email, role: session.role, name: session.name }}>
        <HistoryView />
      </AppShell>
    </MotionConfig>
  )
}
