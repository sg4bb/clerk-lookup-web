import { allUsers, fail, requireAdmin } from '@/lib/admin'
import { searchCount, toMember } from '@/lib/team-server'
import type { TeamMember, TeamResponse } from '@/lib/team-types'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const ctx = await requireAdmin(request)
  if (ctx instanceof Response) return ctx
  const { sb, callerId } = ctx

  try {
    const [users, profiles] = await Promise.all([allUsers(sb), sb.from('profiles').select('id, role')])
    if (profiles.error) throw profiles.error
    const roles = new Map(profiles.data.map((p) => [p.id as string, p.role as string]))

    const counts = await Promise.all(users.map((u) => searchCount(sb, u.id)))
    const now = Date.now()
    const members: TeamMember[] = users.map((u, i) => toMember(u, roles.get(u.id), counts[i], now))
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
