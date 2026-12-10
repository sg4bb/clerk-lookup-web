import 'server-only'

import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'

/**
 * Solo para las rutas del servidor (app/api/...). La clave service_role salta los permisos de la
 * base de datos, así que nunca llega al navegador: no empieza con NEXT_PUBLIC_ y este archivo no
 * se puede importar desde un componente del cliente ('server-only' rompe el build si pasa).
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()

let client: SupabaseClient | null = null

function admin(): SupabaseClient | null {
  if (!url || !serviceKey) return null
  if (!client) client = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  return client
}

/** Respuesta de error con el texto que ve el admin. */
export function fail(status: number, message: string): Response {
  return Response.json({ error: message }, { status })
}

export type AdminContext = { sb: SupabaseClient; callerId: string }
export type UserContext = { sb: SupabaseClient; user: User }

/** Comprueba que quien llama tenga una sesión válida (cualquier rol). */
export async function requireUser(request: Request): Promise<UserContext | Response> {
  const sb = admin()
  if (!sb) return fail(503, 'This isn’t set up on the server yet (missing SUPABASE_SERVICE_ROLE_KEY).')

  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim()
  if (!token) return fail(401, 'Your session expired. Sign in again.')
  const { data, error } = await sb.auth.getUser(token)
  if (error || !data.user) return fail(401, 'Your session expired. Sign in again.')
  return { sb, user: data.user }
}

/**
 * Comprueba que quien llama haya iniciado sesión y sea admin. Devuelve el cliente con permisos de
 * servidor o la respuesta de error que hay que devolver tal cual.
 */
export async function requireAdmin(request: Request): Promise<AdminContext | Response> {
  const ctx = await requireUser(request)
  if (ctx instanceof Response) return ctx
  const { sb, user } = ctx
  const { data: profile } = await sb.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (profile?.role !== 'admin') return fail(403, 'Only admins can manage the team.')
  return { sb, callerId: user.id }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type TargetContext = { ctx: AdminContext; user: User; role: string | null }

/** Para actuar sobre otra cuenta: eres admin, la cuenta existe y no es la tuya. */
export async function requireTarget(request: Request, id: string): Promise<TargetContext | Response> {
  const ctx = await requireAdmin(request)
  if (ctx instanceof Response) return ctx
  if (!UUID.test(id)) return fail(404, 'That account doesn’t exist anymore.')
  if (id === ctx.callerId) return fail(403, 'You can’t change or delete your own account from the Team page.')
  const { data, error } = await ctx.sb.auth.admin.getUserById(id)
  if (error || !data.user) return fail(404, 'That account doesn’t exist anymore.')
  const { data: profile } = await ctx.sb.from('profiles').select('role').eq('id', id).maybeSingle()
  return { ctx, user: data.user, role: (profile?.role as string | undefined) ?? null }
}

/**
 * Cliente con la clave pública, para pedirle a Supabase que mande el correo de cambio de contraseña
 * (ese correo solo sale por el camino normal de "olvidé mi contraseña").
 */
export function publicClient(): SupabaseClient | null {
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  if (!url || !anon) return null
  return createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } })
}

/** La base de datos rechazó el cambio porque dejaría el sistema sin admins (sql/010). */
export function isLastAdminError(error: unknown): boolean {
  const text = String((error as { message?: string } | null)?.message ?? '')
  return text.includes('At least one admin must remain')
}

/** Todas las cuentas de Supabase Auth (de 1000 en 1000). */
export async function allUsers(sb: SupabaseClient): Promise<User[]> {
  const users: User[] = []
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw error
    users.push(...data.users)
    if (data.users.length < 1000) return users
  }
}

export async function adminCount(sb: SupabaseClient): Promise<number> {
  const { count, error } = await sb.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin')
  if (error) throw error
  return count ?? 0
}
