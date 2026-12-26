import { route } from '@/lib/errors'
import { getProfile } from '@/lib/services/me'
import { requireMember } from '@/lib/supabase/user-client'

export const GET = route(async (request) => Response.json(await getProfile(await requireMember(request))))
