import type { User } from '@supabase/supabase-js'
import { allUsers, fail, requireAdmin } from '@/lib/admin'
import { LINK_HOURS, type MemberStatus, type TeamMember, type TeamResponse } from '@/lib/team-types'

export const dynamic = 'force-dynamic'

const HOUR = 3600_000

function later(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a) return false
  if (!b) return true
  return Date.parse(a) > Date.parse(b)
}

function statusOf(u: User, now: number): { status: MemberStatus; linkExpiresAt: string | null } {
  const signedIn = Boolean(u.last_sign_in_at)
  // Invitación sin usar: nunca entró y no confirmó el correo.
  if (u.invited_at && !signedIn && !u.email_confirmed_at) {
    const until = Date.parse(u.invited_at) + LINK_HOURS * HOUR
    return { status: until > now ? 'invited' : 'invite_expired', linkExpiresAt: new Date(until).toISOString() }
  }
  // Enlace para cambiar la contraseña enviado después de su último acceso, y todavía vigente.
  if (u.recovery_sent_at && later(u.recovery_sent_at, u.last_sign_in_at)) {
    const until = Date.parse(u.recovery_sent_at) + LINK_HOURS * HOUR
    if (until > now) return { status: 'reset_sent', linkExpiresAt: new Date(until).toISOString() }
  }
  return { status: 'active', linkExpiresAt: null }
}

function nameOf(u: User): string | null {
  const raw = u.user_metadata?.full_name
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null
}

export async function GET(request: Request) {
  const ctx = await requireAdmin(request)
  if (ctx instanceof Response) return ctx
  const { sb, callerId } = ctx

  try {
    const [users, profiles] = await Promise.all([allUsers(sb), sb.from('profiles').select('id, role')])
    if (profiles.error) throw profiles.error
    const roles = new Map(profiles.data.map((p) => [p.id as string, p.role as string]))

    const counts = await Promise.all(
      users.map(async (u) => {
        const { count } = await sb
          .from('lookup_jobs')
          .select('id', { count: 'exact', head: true })
          .eq('requested_by', u.id)
        return count ?? 0
      }),
    )

    const now = Date.now()
    const members: TeamMember[] = users.map((u, i) => ({
      id: u.id,
      email: u.email ?? '',
      name: nameOf(u),
      role: roles.get(u.id) === 'admin' ? 'admin' : 'user',
      ...statusOf(u, now),
      lastSignInAt: u.last_sign_in_at ?? null,
      createdAt: u.created_at,
      searches: counts[i],
    }))
    // Tú primero; luego admins y usuarios, cada grupo por nombre o correo.
    const label = (m: TeamMember) => (m.name ?? m.email).toLowerCase()
    members.sort(
      (a, b) =>
        Number(b.id === callerId) - Number(a.id === callerId) ||
        Number(b.role === 'admin') - Number(a.role === 'admin') ||
        label(a).localeCompare(label(b)),
    )
    return Response.json({ me: callerId, members } satisfies TeamResponse)
  } catch {
    return fail(502, 'Couldn’t load the team. Try again in a moment.')
  }
}
