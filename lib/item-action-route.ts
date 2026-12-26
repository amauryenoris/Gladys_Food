import { route } from './errors'
import { readId, type IdContext } from './http'
import { changeItem, type ItemAction } from './services/items'
import { requireRole, type Role } from './supabase/user-client'

export function itemActionRoute(action: ItemAction, roles: Role[], status = 200) {
  return route<IdContext>(async (request, context) => {
    const actor = await requireRole(request, ...roles)
    const item = await changeItem(actor, action, await readId(context))
    return Response.json({ item }, { status })
  })
}
