import { readBody, route } from '@/lib/errors'
import { readQuery } from '@/lib/pagination'
import { createOrderRequest, listOrdersQuery } from '@/lib/schemas/orders'
import { createOrder, listOrders } from '@/lib/services/orders'
import { requireRole } from '@/lib/supabase/user-client'

export const GET = route(async (request) => {
  const actor = await requireRole(request, 'admin', 'gestor', 'miembro')
  return Response.json(await listOrders(actor, readQuery(request, listOrdersQuery)))
})

export const POST = route(async (request) => {
  const actor = await requireRole(request, 'admin', 'gestor', 'miembro')
  const order = await createOrder(actor, await readBody(request, createOrderRequest))
  return Response.json({ order }, { status: 201 })
})
