import { readBody, route } from '@/lib/errors'
import { activateRequest } from '@/lib/schemas/auth'
import { activateDevice } from '@/lib/server/pin/activate'

export const POST = route(async (request) => {
  const input = await readBody(request, activateRequest)
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown'
  return Response.json(await activateDevice(input, ip))
})
