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

/**
 * Comprueba que quien llama haya iniciado sesión y sea admin. Devuelve el cliente con permisos de
 * servidor o la respuesta de error que hay que devolver tal cual.
 */
export async function requireAdmin(request: Request): Promise<AdminContext | Response> {
  const sb = admin()
  if (!sb) return fail(503, 'The Team page isn’t set up on the server yet (missing SUPABASE_SERVICE_ROLE_KEY).')

  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim()
  if (!token) return fail(401, 'Your session expired. Sign in again.')
  const { data, error } = await sb.auth.getUser(token)
  if (error || !data.user) return fail(401, 'Your session expired. Sign in again.')

  const { data: profile } = await sb.from('profiles').select('role').eq('id', data.user.id).maybeSingle()
  if (profile?.role !== 'admin') return fail(403, 'Only admins can manage the team.')
  return { sb, callerId: data.user.id }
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
