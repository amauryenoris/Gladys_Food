import { readBody, route } from '@/lib/errors'
import { readId, type IdContext } from '@/lib/http'
import { updateMemberRequest } from '@/lib/schemas/members'
import { deleteAuthUser } from '@/lib/server/pin/members'
import { removeMember, updateMember } from '@/lib/services/members'
import { requireRole } from '@/lib/supabase/user-client'

export const PATCH = route<IdContext>(async (request, context) => {
  const actor = await requireRole(request, 'admin')
  const changes = await readBody(request, updateMemberRequest)
  return Response.json({ member: await updateMember(actor, await readId(context), changes) })
})

export const DELETE = route<IdContext>(async (request, context) => {
  const actor = await requireRole(request, 'admin')
  const userId = await removeMember(actor, await readId(context))
  if (userId) await deleteAuthUser(userId)
  return new Response(null, { status: 204 })
})
