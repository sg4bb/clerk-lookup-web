import { fail, requireUser } from '@/lib/admin'
import { PASSWORD_MIN, PASSWORD_TOO_LONG, passwordTooLong } from '@/lib/validate'

export const dynamic = 'force-dynamic'

/**
 * Poner la contraseña propia al aceptar una invitación o al usar un enlace de cambio: { password }.
 * Solo cambia la de quien llama, y apaga el aviso que lo mandaba a /set-password. Supabase cierra
 * las sesiones abiertas de la cuenta al cambiar la contraseña: la página vuelve a entrar con la nueva.
 */
export async function POST(request: Request) {
  const ctx = await requireUser(request)
  if (ctx instanceof Response) return ctx
  const { sb, user } = ctx

  const body = (await request.json().catch(() => null)) as { password?: unknown } | null
  const password = typeof body?.password === 'string' ? body.password : ''
  if (password.length < PASSWORD_MIN) return fail(400, 'Use at least 8 characters.')
  if (passwordTooLong(password)) return fail(400, PASSWORD_TOO_LONG)

  const { error } = await sb.auth.admin.updateUserById(user.id, {
    password,
    app_metadata: { must_set_password: false },
  })
  if (error) {
    const code = (error as { code?: string }).code ?? ''
    if (code === 'same_password') return fail(400, 'Choose a password different from your current one.')
    if (code === 'weak_password') return fail(400, error.message || 'That password is too easy to guess. Try a longer one.')
    return fail(502, 'Couldn’t save your password. Try again in a moment.')
  }
  return Response.json({ ok: true })
}
