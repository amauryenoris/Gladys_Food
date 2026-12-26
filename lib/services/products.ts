import type { z } from 'zod'
import { AppError } from '@/lib/errors'
import { decodeCursor, pageQuery, toPage } from '@/lib/pagination'
import { createProductRequest, productCursor, updateProductRequest } from '@/lib/schemas/products'
import { unwrap } from '@/lib/supabase/errors'
import type { Actor } from '@/lib/supabase/user-client'

const COLUMNS = 'id, name, unit, default_quantity, category, store_url, active'

export async function listProducts({ client }: Actor, query: z.infer<typeof pageQuery>) {
  const after = decodeCursor(query.cursor, productCursor)
  const rows = unwrap(
    await client.rpc('list_products', {
      p_after_name: after?.[0] ?? null,
      p_after_id: after?.[1] ?? null,
      p_limit: query.limit + 1,
    }),
  )
  return toPage(rows, query.limit)
}

export async function addProduct({ client, member }: Actor, input: z.infer<typeof createProductRequest>) {
  const row = { ...input, family_id: member.family_id }
  return unwrap(await client.from('products').insert(row).select(COLUMNS).single())
}

export async function updateProduct({ client }: Actor, id: string, changes: z.infer<typeof updateProductRequest>) {
  const product = unwrap(await client.from('products').update(changes).eq('id', id).select(COLUMNS).maybeSingle())
  if (!product) throw new AppError('no_encontrado')
  return product
}
