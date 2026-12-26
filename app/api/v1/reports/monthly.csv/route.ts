import { route } from '@/lib/errors'
import { readQuery } from '@/lib/pagination'
import { monthlyQuery } from '@/lib/schemas/reports'
import { monthlyCsv } from '@/lib/services/reports'
import { requireRole } from '@/lib/supabase/user-client'

export const GET = route(async (request) => {
  const actor = await requireRole(request, 'admin', 'gestor', 'miembro')
  const { month } = readQuery(request, monthlyQuery)
  return new Response(await monthlyCsv(actor, month), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="resumen-${month}.csv"`,
    },
  })
})
