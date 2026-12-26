import { z } from 'zod'
import { parseInput, readBody, route } from '@/lib/errors'
import { readQuery } from '@/lib/pagination'
import { createItemRequest, listItemsQuery } from '@/lib/schemas/items'
import { addItem, listItems } from '@/lib/services/items'
import { requireMember, requireRole } from '@/lib/supabase/user-client'

export const GET = route(async (request) => {
  const actor = await requireMember(request)
  return Response.json(await listItems(actor, readQuery(request, listItemsQuery)))
})

export const POST = route(async (request) => {
  const actor = await requireRole(request, 'admin', 'gestor', 'colaborador')
  const input = await readBody(request, createItemRequest)
  const key = parseInput(z.uuid().nullable(), request.headers.get('idempotency-key'))

  const { is_new, ...result } = await addItem(actor, input, key)
  return Response.json(result, { status: is_new ? 201 : 200 })
})
