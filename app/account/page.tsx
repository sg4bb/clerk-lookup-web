'use client'

import { MotionConfig } from 'framer-motion'
import { AccountView } from '@/components/account/account-view'
import { AppShell } from '@/components/app-shell'
import { useSession, useSignedInGate } from '@/lib/auth'

export default function AccountPage() {
  const session = useSession()
  const ready = useSignedInGate(session)
  if (!ready || session.state !== 'in') return <div className="min-h-dvh" />

  return (
    <MotionConfig reducedMotion="user">
      <AppShell user={{ email: session.email, role: session.role, name: session.name }}>
        <AccountView email={session.email} name={session.name} role={session.role} />
      </AppShell>
    </MotionConfig>
  )
}
