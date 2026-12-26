import { readBody, route } from '@/lib/errors'
import { loginRequest } from '@/lib/schemas/auth'
import { loginWithPin } from '@/lib/server/pin/login'

export const POST = route(async (request) => Response.json(await loginWithPin(await readBody(request, loginRequest))))
