/**
 * Reglas de los campos de texto, compartidas por las pantallas y por las rutas del servidor, para que
 * lo que acepta la web sea siempre lo mismo que acepta el servidor.
 */
import { NAME_MAX } from './team-types'

// ---------------------------------------------------------------------------------------------
// Nombres

// Saltos de línea, tabuladores y otros caracteres de control: pasan a ser un espacio.
const CONTROL = /[\p{Cc}\u2028\u2029]/gu
// Caracteres de formato invisibles (ancho cero, el que invierte la dirección del texto…): se quitan.
// Con ellos un nombre puede verse vacío, partido o al revés. Se dejan los que arman emojis
// compuestos (👨‍👩‍👧, algunas banderas) y los que necesitan idiomas como el persa.
const INVISIBLE = /(?![\u200C\u200D\u{E0020}-\u{E007F}])\p{Cf}/gu

/** Las letras tal como se ven: un emoji o una letra con su acento cuentan como una. */
function graphemes(text: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (s) => s.segment)
  }
  return Array.from(text) // navegadores viejos: por lo menos no parte un emoji por la mitad
}

/** Corta a un máximo de caracteres sin partir un emoji ni una letra con acento combinado. */
function clamp(text: string, max: number) {
  const parts = graphemes(text)
  return parts.length > max ? parts.slice(0, max).join('') : text
}

/** Cuántos caracteres "de verdad" tiene (un emoji cuenta como uno). */
export function nameLength(text: string) {
  return graphemes(text).length
}

/** Mientras se escribe: quita lo invisible y no deja pasar de NAME_MAX. Los espacios se dejan. */
export function typingName(text: string) {
  return clamp(text.replace(CONTROL, ' ').replace(INVISIBLE, ''), NAME_MAX)
}

/** Al guardar o mostrar: sin invisibles, sin espacios repetidos ni en los extremos, hasta NAME_MAX. */
export function cleanName(text: string) {
  const plain = text.replace(CONTROL, ' ').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim()
  return clamp(plain, NAME_MAX).trim()
}

// ---------------------------------------------------------------------------------------------
// Correos

/** El máximo que admite un correo (RFC 5321). */
export const EMAIL_MAX = 254

/** Quita los espacios de los extremos y lo pasa a minúsculas. */
export function cleanEmail(text: string) {
  return text.trim().toLowerCase()
}

/**
 * algo@dominio.ext sin espacios, sin puntos al principio, al final ni seguidos, y con un dominio de
 * partes válidas. Supabase hace su propia comprobación encima; esta es para avisar a tiempo y claro.
 */
export function isValidEmail(text: string) {
  const email = text.trim()
  if (!email || email.length > EMAIL_MAX || /\s/.test(email)) return false
  const at = email.indexOf('@')
  if (at <= 0 || at !== email.lastIndexOf('@')) return false
  const local = email.slice(0, at)
  const domain = email.slice(at + 1)
  if (local.length > 64) return false
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false
  const labels = domain.split('.')
  if (labels.length < 2) return false
  return labels.every((label) => /^[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?$/u.test(label))
}

// ---------------------------------------------------------------------------------------------
// Contraseñas: se aceptan todos los caracteres y nunca se recortan los espacios.

export const PASSWORD_MIN = 8
/** El límite real es de 72 bytes (lo que admite Supabase), no de 72 letras: "ñ" ocupa 2 y un emoji 4. */
export const PASSWORD_MAX_BYTES = 72

export function passwordBytes(password: string) {
  return new TextEncoder().encode(password).length
}

export function passwordTooLong(password: string) {
  return passwordBytes(password) > PASSWORD_MAX_BYTES
}

export const PASSWORD_TOO_LONG =
  'That password is too long. Use a shorter one: up to 72 letters, fewer if it has accents or emoji.'
