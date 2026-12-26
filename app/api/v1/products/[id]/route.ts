import { readBody, route } from '@/lib/errors'
import { readId, type IdContext } from '@/lib/http'
import { updateProductRequest } from '@/lib/schemas/products'
import { updateProduct } from '@/lib/services/products'
import { requireRole } from '@/lib/supabase/user-client'

export const PATCH = route<IdContext>(async (request, context) => {
  const actor = await requireRole(request, 'admin', 'gestor')
  const changes = await readBody(request, updateProductRequest)
  return Response.json({ product: await updateProduct(actor, await readId(context), changes) })
})
