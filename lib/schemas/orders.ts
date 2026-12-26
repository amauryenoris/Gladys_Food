import { z } from 'zod'
import { pageQuery } from '@/lib/pagination'

const MAX_LINES = 100
const MAX_MONEY = 99_999_999.99

const money = z.number().nonnegative().max(MAX_MONEY).multipleOf(0.01)
const storeName = z.string().trim().min(1).max(80)
const storeUrl = z.url({ protocol: /^https?$/ }).max(500)
const orderNumber = z.string().trim().min(1).max(80)
const note = z.string().trim().max(500)
const currency = z.string().regex(/^[A-Z]{3}$/)
const purchasedAt = z.iso.datetime({ offset: true })
const lines = z
  .array(z.object({ item_id: z.uuid(), price: money.nullish() }))
  .min(1)
  .max(MAX_LINES)
  .refine((value) => new Set(value.map((line) => line.item_id)).size === value.length)

export const month = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/)
export const orderStatus = z.enum(['comprado', 'entregado', 'cancelado'])
export const listOrdersQuery = pageQuery.extend({ month: month.optional() })
export const orderCursor = z.tuple([z.string(), z.uuid()])

export const createOrderRequest = z.object({
  store_name: storeName,
  store_url: storeUrl.nullish(),
  order_number: orderNumber.nullish(),
  purchased_at: purchasedAt.nullish(),
  estimated_delivery: z.iso.date().nullish(),
  currency: currency.default('USD'),
  shipping_cost: money.default(0),
  total: money,
  note: note.nullish(),
  items: lines,
})

export const updateOrderRequest = z
  .object({
    store_name: storeName,
    store_url: storeUrl.nullable(),
    order_number: orderNumber.nullable(),
    purchased_at: purchasedAt,
    estimated_delivery: z.iso.date().nullable(),
    currency,
    shipping_cost: money,
    total: money,
    note: note.nullable(),
    items: lines,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0)

const orderLine = z.object({
  item_id: z.uuid(), name: z.string(), quantity: z.number(), unit: z.string(), price: z.number().nullable(),
  status: z.string(),
})

export const order = z.object({
  id: z.uuid(), buyer_id: z.uuid(), buyer_name: z.string(), store_name: z.string(),
  store_url: z.string().nullable(), order_number: z.string().nullable(), purchased_at: z.string(),
  estimated_delivery: z.string().nullable(), status: orderStatus, currency: z.string(),
  shipping_cost: z.number(), total: z.number(), note: z.string().nullable(), items: z.array(orderLine),
})

export const orderResponse = z.object({ order })
export const orderList = z.object({ data: z.array(order), next_cursor: z.string().nullable() })
