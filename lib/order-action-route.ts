import { route } from './errors'
import { readId, type IdContext } from './http'
import { changeOrder, type OrderAction } from './services/orders'
import { requireRole, type Role } from './supabase/user-client'

export function orderActionRoute(action: OrderAction, roles: Role[]) {
  return route<IdContext>(async (request, context) => {
    const actor = await requireRole(request, ...roles)
    const order = await changeOrder(actor, action, await readId(context))
    return Response.json({ order })
  })
}
