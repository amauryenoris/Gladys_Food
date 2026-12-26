import { readBody, route } from '@/lib/errors'
import { readId, type IdContext } from '@/lib/http'
import { updateOrderRequest } from '@/lib/schemas/orders'
import { getOrder, updateOrder } from '@/lib/services/orders'
import { requireRole } from '@/lib/supabase/user-client'

export const GET = route<IdContext>(async (request, context) => {
  const actor = await requireRole(request, 'admin', 'gestor', 'miembro')
  return Response.json({ order: await getOrder(actor, await readId(context)) })
})

export const PATCH = route<IdContext>(async (request, context) => {
  const actor = await requireRole(request, 'admin', 'gestor', 'miembro')
  const id = await readId(context)
  const order = await updateOrder(actor, id, await readBody(request, updateOrderRequest))
  return Response.json({ order })
})
