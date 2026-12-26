import { readBody, route } from '@/lib/errors'
import { pageQuery, readQuery } from '@/lib/pagination'
import { createMemberRequest } from '@/lib/schemas/members'
import { createMember } from '@/lib/server/pin/members'
import { listMembers } from '@/lib/services/members'
import { requireRole } from '@/lib/supabase/user-client'

export const GET = route(async (request) => {
  const actor = await requireRole(request, 'admin', 'gestor', 'miembro')
  return Response.json(await listMembers(actor, readQuery(request, pageQuery)))
})

export const POST = route(async (request) => {
  const { userId } = await requireRole(request, 'admin')

  const input = await readBody(request, createMemberRequest)
  return Response.json(await createMember(userId, input), { status: 201 })
})
