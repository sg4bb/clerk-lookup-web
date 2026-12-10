import type { Role } from './auth'

/**
 * Estado de una cuenta en la pantalla Team.
 * - active: ya entró al menos una vez (o confirmó su correo).
 * - invited / invite_expired: se le mandó la invitación y todavía no la usó; el enlace vale 24 h.
 * - reset_sent: se le mandó un enlace para cambiar la contraseña y todavía no volvió a entrar.
 */
export type MemberStatus = 'active' | 'invited' | 'invite_expired' | 'reset_sent'

export type TeamMember = {
  id: string
  email: string
  /** Nombre que la persona puso en su cuenta; null si todavía no tiene. */
  name: string | null
  role: Role
  status: MemberStatus
  /** Hasta cuándo vale el enlace (invitación o cambio de contraseña). */
  linkExpiresAt: string | null
  lastSignInAt: string | null
  createdAt: string
  /** Búsquedas guardadas a su nombre (para el aviso al borrar). */
  searches: number
}

export type TeamResponse = { me: string; members: TeamMember[] }

/** Lo que dura un enlace de invitación o de cambio de contraseña. */
export const LINK_HOURS = 24

/** Largo máximo de un nombre (Your account, invitación). */
export const NAME_MAX = 30
