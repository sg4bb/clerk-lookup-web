import { fail, requireTarget } from '@/lib/admin'
import { emailError, searchCount, setPasswordUrl, toMember } from '@/lib/team-server'

export const dynamic = 'force-dynamic'

/** Volver a mandar la invitación (sirve también si la anterior venció). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const found = await requireTarget(request, (await params).id)
  if (found instanceof Response) return found
  const { ctx, user } = found

  if (user.email_confirmed_at || user.last_sign_in_at) {
    return fail(409, 'They already accepted the invite. Send a reset link instead if they can’t sign in.')
  }
  const { error } = await ctx.sb.auth.admin.inviteUserByEmail(user.email ?? '', {
    redirectTo: setPasswordUrl(request),
    data: user.user_metadata,
  })
  if (error) {
    const { status, message } = emailError(error)
    return fail(status, message)
  }
  const { data } = await ctx.sb.auth.admin.getUserById(user.id)
  return Response.json({ member: toMember(data.user ?? user, found.role, await searchCount(ctx.sb, user.id)) })
}
