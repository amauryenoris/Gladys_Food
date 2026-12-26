import { readBody, route } from '@/lib/errors'
import { refreshRequest } from '@/lib/schemas/auth'
import { refreshSession } from '@/lib/server/pin/session'

export const POST = route(async (request) => {
  const input = await readBody(request, refreshRequest)
  return Response.json(await refreshSession(input.device_credential, input.refresh_token))
})
