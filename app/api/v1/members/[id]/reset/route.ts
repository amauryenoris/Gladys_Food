import { AppError, parseInput, route } from '@/lib/errors'
import { memberId } from '@/lib/schemas/members'
import { resetAccess } from '@/lib/server/pin/members'
import { requireMember } from '@/lib/supabase/user-client'

type Context = { params: Promise<{ id: string }> }

export const POST = route<Context>(async (request, context) => {
  const { userId, member } = await requireMember(request)
  if (member.role !== 'admin') throw new AppError('sin_permiso')

  const id = parseInput(memberId, (await context.params).id)
  return Response.json(await resetAccess(userId, id))
})
