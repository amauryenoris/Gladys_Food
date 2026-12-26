import { route } from '@/lib/errors'
import { readId, type IdContext } from '@/lib/http'
import { resetAccess } from '@/lib/server/pin/members'
import { requireRole } from '@/lib/supabase/user-client'

export const POST = route<IdContext>(async (request, context) => {
  const { userId } = await requireRole(request, 'admin')
  return Response.json(await resetAccess(userId, await readId(context)))
})
