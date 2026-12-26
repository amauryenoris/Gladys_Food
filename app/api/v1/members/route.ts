import { AppError, readBody, route } from '@/lib/errors'
import { createMemberRequest } from '@/lib/schemas/members'
import { createMember } from '@/lib/server/pin/members'
import { requireMember } from '@/lib/supabase/user-client'

export const POST = route(async (request) => {
  const { userId, member } = await requireMember(request)
  if (member.role !== 'admin') throw new AppError('sin_permiso')

  const input = await readBody(request, createMemberRequest)
  return Response.json(await createMember(userId, input), { status: 201 })
})
