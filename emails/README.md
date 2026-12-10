# Correos de Clerk Lookup (invitar y cambiar contraseña)

Los correos los manda **Supabase**, por una cuenta de Gmail dedicada. Aquí están las dos
plantillas y los pasos para dejarlo andando. Nada de esto va en el código: se configura una vez en
el panel de Supabase (y en Google).

| Archivo              | Plantilla en Supabase | Asunto sugerido                       |
| -------------------- | --------------------- | ------------------------------------- |
| `invite.html`        | Invite user           | You’re invited to Clerk Lookup        |
| `reset-password.html`| Reset password        | Set a new password for Clerk Lookup   |

Los enlaces llevan a `/set-password` de este mismo sitio (`{{ .RedirectTo }}`), con el
`token_hash`. El enlace se usa recién cuando la persona guarda su contraseña, así que si el antivirus
del correo abre el enlace antes, no lo gasta.

## 1. Gmail (una sola vez)

1. Usa una cuenta de Gmail solo para esto (no la personal).
2. Activa la verificación en dos pasos: Cuenta de Google > Seguridad.
3. Crea una **contraseña de aplicación**: Cuenta de Google > Seguridad > Contraseñas de aplicaciones.
   Son 16 letras. Va solo en Supabase: no la pegues en el código, en `.env` ni en un chat.

Gmail deja mandar unos 500 correos por día; sobra para invitaciones y cambios de contraseña.

## 2. Supabase: SMTP

Authentication > Emails > **SMTP Settings** (activar "custom SMTP"):

- Host: `smtp.gmail.com`
- Port: `465`
- Username: la dirección de Gmail
- Password: la contraseña de aplicación
- Sender email: la misma dirección de Gmail
- Sender name: `Clerk Lookup`

## 3. Supabase: plantillas

Authentication > Emails > **Templates**:

- **Invite user**: pega el asunto de la tabla y todo el contenido de `invite.html`.
- **Reset password**: pega el asunto y todo el contenido de `reset-password.html`.

Si cambias una plantilla aquí, vuelve a pegarla en Supabase (este archivo es la copia de referencia).

## 4. Supabase: duración de los enlaces (24 h)

Authentication > Sign In / Providers > **Email** > *Email OTP Expiration*: `86400` (segundos).
Es lo máximo que permite Supabase y lo que la pantalla Team muestra como "24 h left".

## 5. Supabase: direcciones permitidas

Authentication > **URL Configuration**:

- Site URL: `http://localhost:3000` (cuando esté en Vercel, la dirección de Vercel).
- Redirect URLs: agrega `http://localhost:3000/**` y, más adelante, `https://TU-DOMINIO/**`.

Si una dirección no está en la lista, Supabase usa el Site URL; el sitio igual reenvía el enlace a
`/set-password`, pero conviene que estén las dos.

## 6. Supabase: límite de correos

Authentication > **Rate Limits** > emails por hora. Con SMTP propio arranca en unas 30 por hora;
súbelo si alguna vez invitas a mucha gente de golpe. Si se pasa, la pantalla Team avisa
"Too many emails sent in the last hour".

## Si los correos caen en Spam

Es normal al principio: la cuenta de Gmail es nueva y los enlaces apuntan a `localhost`, que a los
filtros les parece raro. Ayuda:

- Usar los asuntos de la tabla de arriba (dicen qué es y de dónde viene) y el mismo nombre de
  remitente siempre: `Clerk Lookup`.
- Marcar "No es spam" las primeras veces y agregar la dirección a tus contactos.
- Cuando el sitio esté en Vercel, los enlaces a un dominio real ya no levantan sospecha.
- Si algún día se manda mucho más, lo definitivo es un dominio propio con un servicio de correo
  (Resend, Postmark) que firme los correos con SPF y DKIM.

## Cómo probarlo

- Invita a una dirección tuya que no sea la del admin (en Gmail sirve `tucorreo+prueba@gmail.com`).
- Abre el enlace del correo en una **ventana de incógnito**: si lo abres donde tienes la sesión de
  admin, esa sesión pasa a ser la de la persona invitada.
