import { route } from '@/lib/errors'
import { readQuery } from '@/lib/pagination'
import { monthlyQuery } from '@/lib/schemas/reports'
import { purchaseHistory } from '@/lib/services/reports'
import { requireRole } from '@/lib/supabase/user-client'

export const GET = route(async (request) => {
  const actor = await requireRole(request, 'admin', 'gestor', 'miembro')
  const { month } = readQuery(request, monthlyQuery)
  return Response.json({ month, data: await purchaseHistory(actor, month) })
})
