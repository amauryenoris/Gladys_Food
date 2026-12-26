import { readBody, route } from '@/lib/errors'
import { readId, type IdContext } from '@/lib/http'
import { updateItemRequest } from '@/lib/schemas/items'
import { deleteItem, updateItem } from '@/lib/services/items'
import { requireRole } from '@/lib/supabase/user-client'

export const PATCH = route<IdContext>(async (request, context) => {
  const actor = await requireRole(request, 'admin', 'gestor')
  const changes = await readBody(request, updateItemRequest)
  return Response.json({ item: await updateItem(actor, await readId(context), changes) })
})

export const DELETE = route<IdContext>(async (request, context) => {
  const actor = await requireRole(request, 'admin', 'gestor')
  await deleteItem(actor, await readId(context))
  return new Response(null, { status: 204 })
})
