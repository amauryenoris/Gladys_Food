import { route } from '@/lib/errors'
import { readQuery } from '@/lib/pagination'
import { monthlyQuery } from '@/lib/schemas/reports'
import { monthlyReport } from '@/lib/services/reports'
import { requireRole } from '@/lib/supabase/user-client'

export const GET = route(async (request) => {
  const actor = await requireRole(request, 'admin', 'gestor', 'miembro')
  return Response.json(await monthlyReport(actor, readQuery(request, monthlyQuery).month))
})
