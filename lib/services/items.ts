import type { z } from 'zod'
import { decodeCursor, toPage } from '@/lib/pagination'
import { AppError } from '@/lib/errors'
import { createItemRequest, itemCursor, listItemsQuery, updateItemRequest } from '@/lib/schemas/items'
import { toAppError, unwrap } from '@/lib/supabase/errors'
import type { Actor } from '@/lib/supabase/user-client'

export async function listItems({ client }: Actor, query: z.infer<typeof listItemsQuery>) {
  const after = decodeCursor(query.cursor, itemCursor)
  const rows = unwrap(
    await client.rpc('list_items', {
      p_status: query.status ?? null,
      p_after_urgent: after?.[0] ?? null,
      p_after_created_at: after?.[1] ?? null,
      p_after_id: after?.[2] ?? null,
      p_limit: query.limit + 1,
    }),
  )
  return toPage(rows, query.limit)
}

export async function addItem({ client }: Actor, input: z.infer<typeof createItemRequest>, key: string | null) {
  return unwrap(
    await client.rpc('add_item', {
      p_name: input.name,
      p_quantity: input.quantity,
      p_unit: input.unit,
      p_urgent: input.urgent,
      p_note: input.note ?? null,
      p_product_id: input.product_id ?? null,
      p_idempotency_key: key,
    }),
  ) as { item: unknown; already_listed: boolean; is_new: boolean }
}

export async function updateItem({ client }: Actor, id: string, changes: z.infer<typeof updateItemRequest>) {
  const rows = unwrap(await client.from('items').update(changes).eq('id', id).select('id'))
  if (!rows?.length) throw new AppError('no_encontrado')
  return unwrap(await client.rpc('get_item', { p_item_id: id }))
}

export async function deleteItem({ client }: Actor, id: string) {
  const deleted = unwrap(await client.from('items').delete().eq('id', id).select('id'))
  if (deleted?.length) return
  const { error } = await client.rpc('get_item', { p_item_id: id })
  throw error ? toAppError(error) : new AppError('no_disponible')
}

export type ItemAction = 'claim_item' | 'buy_item' | 'release_item' | 'deliver_item' | 'reorder_item'

export async function changeItem({ client }: Actor, action: ItemAction, id: string) {
  return unwrap(await client.rpc(action, { p_item_id: id }))
}
