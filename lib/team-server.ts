import 'server-only'

import type { SupabaseClient, User } from '@supabase/supabase-js'
import type { Role } from './auth'
import { LINK_HOURS, NAME_MAX, type MemberStatus, type TeamMember } from './team-types'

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
  // El tope de la pantalla Your account también se aplica aquí: el nombre se guarda en la propia
  // cuenta y alguien podría escribirlo directo en Supabase, sin pasar por la web.
  const raw = u.user_metadata?.full_name
  return typeof raw === 'string' && raw.trim() ? raw.trim().slice(0, NAME_MAX) : null
}

/** Una cuenta de Supabase Auth tal como la ve la pantalla Team. */
export function toMember(u: User, role: string | null | undefined, searches: number, now = Date.now()): TeamMember {
  return {
    id: u.id,
    email: u.email ?? '',
    name: nameOf(u),
    role: role === 'admin' ? 'admin' : 'user',
    ...statusOf(u, now),
    lastSignInAt: u.last_sign_in_at ?? null,
    createdAt: u.created_at,
    searches,
  }
}

export async function searchCount(sb: SupabaseClient, userId: string): Promise<number> {
  const { count } = await sb.from('lookup_jobs').select('id', { count: 'exact', head: true }).eq('requested_by', userId)
  return count ?? 0
}

/**
 * Adónde lleva el enlace del correo: la página para poner la contraseña en este mismo sitio
 * (localhost en desarrollo, el dominio de Vercel en producción). Supabase solo lo acepta si la
 * dirección está en Authentication > URL Configuration > Redirect URLs.
 */
export function setPasswordUrl(request: Request): string {
  return `${new URL(request.url).origin}/set-password`
}

export const isRole = (value: unknown): value is Role => value === 'user' || value === 'admin'

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Texto para el admin según lo que respondió Supabase al mandar un correo. */
export function emailError(error: { status?: number; code?: string; message?: string }): { status: number; message: string } {
  const code = error.code ?? ''
  const text = (error.message ?? '').toLowerCase()
  if (error.status === 429 || code === 'over_email_send_rate_limit' || text.includes('rate limit')) {
    return { status: 429, message: 'Too many emails sent in the last hour. Try again later.' }
  }
  if (code === 'email_exists' || text.includes('already been registered')) {
    return { status: 409, message: 'There’s already an account with that email.' }
  }
  if (code === 'email_address_invalid' || text.includes('invalid')) {
    return { status: 400, message: 'That email address doesn’t look right.' }
  }
  return { status: 502, message: 'Couldn’t send the email. Check the email settings in Supabase and try again.' }
}
