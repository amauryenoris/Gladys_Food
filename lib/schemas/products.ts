import { z } from 'zod'

const fields = {
  name: z.string().trim().min(1).max(80),
  unit: z.string().trim().min(1).max(20),
  default_quantity: z.number().positive().max(99_999).multipleOf(0.01),
  category: z.string().trim().max(40).nullable(),
  // Web links only: this value is later rendered as an anchor.
  store_url: z.url({ protocol: /^https?$/ }).max(500).nullable(),
  active: z.boolean(),
}

export const createProductRequest = z.object({
  ...fields,
  default_quantity: fields.default_quantity.default(1),
  category: fields.category.optional(),
  store_url: fields.store_url.optional(),
  active: fields.active.default(true),
})

export const updateProductRequest = z.object(fields).partial().refine((value) => Object.keys(value).length > 0)
export const productCursor = z.tuple([z.string(), z.uuid()])

export const product = z.object({
  id: z.uuid(), name: z.string(), unit: z.string(), default_quantity: z.number(),
  category: z.string().nullable(), store_url: z.string().nullable().optional(), active: z.boolean().optional(),
})
export const productResponse = z.object({ product })
export const productList = z.object({ data: z.array(product), next_cursor: z.string().nullable() })
