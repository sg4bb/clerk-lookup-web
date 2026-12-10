import { adminCount, fail, isLastAdminError, requireTarget } from '@/lib/admin'

export const dynamic = 'force-dynamic'

const BUCKET = 'incident-reports'

/** Cambiar el rol: { role: 'user' | 'admin' }. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const found = await requireTarget(request, (await params).id)
  if (found instanceof Response) return found
  const { ctx } = found
  const id = found.user.id

  const body = (await request.json().catch(() => null)) as { role?: unknown } | null
  const role = body?.role
  if (role !== 'user' && role !== 'admin') return fail(400, 'Pick User or Admin.')

  try {
    if (found.role === 'admin' && role === 'user' && (await adminCount(ctx.sb)) <= 1) {
      return fail(409, 'At least one admin must remain.')
    }
    const { error } = await ctx.sb.from('profiles').upsert({ id, role }, { onConflict: 'id' })
    if (error) throw error
    return Response.json({ id, role })
  } catch (error) {
    if (isLastAdminError(error)) return fail(409, 'At least one admin must remain.')
    return fail(502, 'Couldn’t change the role. Try again in a moment.')
  }
}

/** Borrar la cuenta. Con ?purge=1 también borra sus búsquedas y los PDF guardados. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const found = await requireTarget(request, (await params).id)
  if (found instanceof Response) return found
  const { ctx } = found
  const id = found.user.id
  const purge = new URL(request.url).searchParams.get('purge') === '1'

  try {
    if (found.role === 'admin' && (await adminCount(ctx.sb)) <= 1) {
      return fail(409, 'At least one admin must remain.')
    }

    if (purge) {
      const { data: jobs, error } = await ctx.sb.from('lookup_jobs').select('id').eq('requested_by', id)
      if (error) throw error
      // Cada búsqueda guarda sus archivos en una carpeta con su id dentro del bucket.
      for (const job of jobs ?? []) {
        const { data: files } = await ctx.sb.storage.from(BUCKET).list(job.id as string, { limit: 1000 })
        const paths = (files ?? []).map((f) => `${job.id}/${f.name}`)
        if (paths.length) {
          const { error: rmError } = await ctx.sb.storage.from(BUCKET).remove(paths)
          if (rmError) throw rmError
        }
      }
      const { error: delError } = await ctx.sb.from('lookup_jobs').delete().eq('requested_by', id)
      if (delError) throw delError
    }

    // Su fila en profiles se borra sola (on delete cascade).
    const { error } = await ctx.sb.auth.admin.deleteUser(id)
    if (error) throw error
    return Response.json({ id, purged: purge })
  } catch (error) {
    if (isLastAdminError(error)) return fail(409, 'At least one admin must remain.')
    return fail(502, 'Couldn’t delete the account. Try again in a moment.')
  }
}
