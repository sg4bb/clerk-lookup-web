/**
 * Cabeceras de seguridad para todas las páginas:
 * - Ningún otro sitio puede mostrar esta web dentro de un iframe (así nadie la tapa con algo
 *   engañoso para que se hagan clics sin querer, por ejemplo en Team).
 * - El navegador no adivina el tipo de un archivo distinto al que dice el servidor.
 * - Al abrir un enlace a otro sitio solo se manda el dominio, nunca la dirección completa.
 * - Cámara, micrófono y ubicación quedan apagados: la web no los usa.
 */
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
}

export default nextConfig
