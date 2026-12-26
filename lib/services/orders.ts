import type { z } from 'zod'
import { decodeCursor, toPage } from '@/lib/pagination'
import { createOrderRequest, listOrdersQuery, orderCursor, updateOrderRequest } from '@/lib/schemas/orders'
import { unwrap } from '@/lib/supabase/errors'
import type { Actor } from '@/lib/supabase/user-client'

const firstDay = (month: string) => `${month}-01`

export async function listOrders({ client }: Actor, query: z.infer<typeof listOrdersQuery>) {
  const after = decodeCursor(query.cursor, orderCursor)
  const rows = unwrap(
    await client.rpc('list_orders', {
      p_month: query.month ? firstDay(query.month) : null,
      p_after_purchased_at: after?.[0] ?? null,
      p_after_id: after?.[1] ?? null,
      p_limit: query.limit + 1,
    }),
  )
  return toPage(rows, query.limit)
}

export async function getOrder({ client }: Actor, id: string) {
  return unwrap(await client.rpc('get_order', { p_order_id: id }))
}

export async function createOrder({ client }: Actor, input: z.infer<typeof createOrderRequest>) {
  const { items, ...order } = input
  return unwrap(await client.rpc('create_order', { p_order: order, p_items: items }))
}

export async function updateOrder({ client }: Actor, id: string, input: z.infer<typeof updateOrderRequest>) {
  const { items = [], ...changes } = input
  return unwrap(await client.rpc('update_order', { p_order_id: id, p_changes: changes, p_items: items }))
}

export type OrderAction = 'deliver_order' | 'cancel_order'

export async function changeOrder({ client }: Actor, action: OrderAction, id: string) {
  return unwrap(await client.rpc(action, { p_order_id: id }))
}
