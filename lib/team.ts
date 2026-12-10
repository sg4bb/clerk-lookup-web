'use client'

import { recheckSession, type Role } from './auth'
import { supabase } from './supabase'
import type { TeamMember, TeamResponse } from './team-types'

/** Error de /api/team con el texto que ve el admin y el código HTTP (0 si no hubo respuesta). */
export class TeamError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

/** Llama a /api/team con el token de la sesión. Lanza TeamError con el texto que ve el admin. */
async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase().auth.getSession()
  const token = data.session?.access_token
  if (!token) {
    recheckSession()
    throw new TeamError('Your session expired. Sign in again.', 401)
  }
  let res: Response
  try {
    res = await fetch(path, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      cache: 'no-store',
    })
  } catch {
    throw new TeamError('Couldn’t reach the server. Check your connection and try again.', 0)
  }
  const body = (await res.json().catch(() => null)) as (T & { error?: string }) | null
  // El servidor dice que la sesión ya no vale: se confirma y, si es así, se va al login.
  if (res.status === 401) recheckSession()
  if (!res.ok) throw new TeamError(body?.error ?? 'Something went wrong. Try again in a moment.', res.status)
  return body as T
}

export const loadTeam = () => call<TeamResponse>('/api/team')

export const changeRole = (id: string, role: Role) =>
  call<{ id: string; role: Role }>(`/api/team/${id}`, { method: 'PATCH', body: JSON.stringify({ role }) })

export const deleteMember = (id: string, purge: boolean) =>
  call<{ id: string; purged: boolean }>(`/api/team/${id}${purge ? '?purge=1' : ''}`, { method: 'DELETE' })

export const inviteMember = (email: string, name: string, role: Role) =>
  call<{ member: TeamMember }>('/api/team/invite', { method: 'POST', body: JSON.stringify({ email, name, role }) })

export const resendInvite = (id: string) => call<{ member: TeamMember }>(`/api/team/${id}/invite`, { method: 'POST' })

export const sendReset = (id: string) => call<{ member: TeamMember }>(`/api/team/${id}/reset`, { method: 'POST' })

/** Poner tu propia contraseña (invitación o enlace de cambio). */
export const setOwnPassword = (password: string) =>
  call<{ ok: true }>('/api/account/password', { method: 'POST', body: JSON.stringify({ password }) })
