import { route } from '@/lib/errors'
import { closeSession } from '@/lib/server/pin/session'
import { readBearer } from '@/lib/supabase/user-client'

export const POST = route(async (request) => {
  await closeSession(readBearer(request))
  return new Response(null, { status: 204 })
})
