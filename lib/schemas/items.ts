import { z } from 'zod'
import { pageQuery } from '@/lib/pagination'

const name = z.string().trim().min(1).max(80)
const unit = z.string().trim().min(1).max(20)
const quantity = z.number().positive().max(99_999).multipleOf(0.01)
const note = z.string().trim().max(500)

export const status = z.enum(['falta', 'reservado', 'comprado', 'entregado'])
export const listItemsQuery = pageQuery.extend({ status: status.optional() })
export const itemCursor = z.tuple([z.boolean(), z.string(), z.uuid()])

export const createItemRequest = z.object({
  name,
  quantity,
  unit,
  urgent: z.boolean().default(false),
  note: note.nullish(),
  product_id: z.uuid().nullish(),
})

export const updateItemRequest = z
  .object({ name, quantity, unit, urgent: z.boolean(), note: note.nullable() })
  .partial()
  .refine((value) => Object.keys(value).length > 0)

// The colaborador receives only the first block of fields.
export const item = z.object({
  id: z.uuid(), name: z.string(), quantity: z.number(), unit: z.string(), urgent: z.boolean(), status,
  product_id: z.uuid().nullable().optional(),
  note: z.string().nullable().optional(),
  created_at: z.string().optional(),
  created_by: z.uuid().optional(),
  created_by_name: z.string().optional(),
  claimed_by: z.uuid().nullable().optional(),
  claimed_by_name: z.string().nullable().optional(),
  claimed_at: z.string().nullable().optional(),
  delivered_at: z.string().nullable().optional(),
})

export const itemResponse = z.object({ item })
export const createItemResponse = itemResponse.extend({ already_listed: z.boolean() })
export const itemList = z.object({ data: z.array(item), next_cursor: z.string().nullable() })
