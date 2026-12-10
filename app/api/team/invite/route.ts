import { fail, requireAdmin } from '@/lib/admin'
import { EMAIL_RE, emailError, isRole, setPasswordUrl, toMember } from '@/lib/team-server'
import { NAME_MAX } from '@/lib/team-types'

export const dynamic = 'force-dynamic'

/**
 * Invitar a alguien: { email, name?, role }. Supabase le manda el correo de invitación (plantilla
 * "Invite user") con un enlace a /set-password que vale 24 h; ahí elige su contraseña.
 */
export async function POST(request: Request) {
  const ctx = await requireAdmin(request)
  if (ctx instanceof Response) return ctx
  const { sb } = ctx

  const body = (await request.json().catch(() => null)) as { email?: unknown; name?: unknown; role?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, NAME_MAX) : ''
  const role = body?.role
  if (!EMAIL_RE.test(email)) return fail(400, 'Enter a valid email address.')
  if (!isRole(role)) return fail(400, 'Pick User or Admin.')

  const { data, error } = await sb.auth.admin.inviteUserByEmail(email, {
    redirectTo: setPasswordUrl(request),
    data: name ? { full_name: name } : undefined,
  })
  if (error || !data.user) {
    const { status, message } = emailError(error ?? {})
    return fail(status, message)
  }

  try {
    // La fila en profiles la crea un trigger (sql/002) como 'user'; aquí se pone el rol elegido.
    const { error: roleError } = await sb.from('profiles').upsert({ id: data.user.id, email, role }, { onConflict: 'id' })
    if (roleError) throw roleError
    // Hasta que elija su contraseña, el sitio lo manda a /set-password (lo apaga /api/account/password).
    const { data: updated, error: flagError } = await sb.auth.admin.updateUserById(data.user.id, {
      app_metadata: { must_set_password: true },
    })
    if (flagError) throw flagError
    return Response.json({ member: toMember(updated.user ?? data.user, role, 0) })
  } catch {
    return fail(502, 'The invite was sent, but the role couldn’t be saved. Refresh the list and set it again.')
  }
}
