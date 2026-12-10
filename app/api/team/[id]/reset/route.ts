import { fail, publicClient, requireTarget } from '@/lib/admin'
import { emailError, searchCount, setPasswordUrl, toMember } from '@/lib/team-server'

export const dynamic = 'force-dynamic'

/**
 * Mandar un enlace para cambiar la contraseña (plantilla "Reset password"). Vale 24 h; su
 * contraseña actual sigue funcionando hasta que elija una nueva.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const found = await requireTarget(request, (await params).id)
  if (found instanceof Response) return found
  const { ctx, user } = found

  if (!user.email_confirmed_at && !user.last_sign_in_at) {
    return fail(409, 'They haven’t accepted their invite yet. Resend the invite instead.')
  }
  const client = publicClient()
  if (!client) return fail(503, 'Sign-in isn’t set up on the server (missing NEXT_PUBLIC_SUPABASE_ANON_KEY).')

  const { error } = await client.auth.resetPasswordForEmail(user.email ?? '', { redirectTo: setPasswordUrl(request) })
  if (error) {
    const { status, message } = emailError(error)
    return fail(status, message)
  }
  const { data } = await ctx.sb.auth.admin.getUserById(user.id)
  return Response.json({ member: toMember(data.user ?? user, found.role, await searchCount(ctx.sb, user.id)) })
}
