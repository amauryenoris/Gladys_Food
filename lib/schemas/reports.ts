import { z } from 'zod'
import { month } from './orders'

export const monthlyQuery = z.object({ month })

const amount = z.object({ currency: z.string(), total: z.number() })
const reportLine = z.object({
  order_id: z.uuid(), store_name: z.string(), name: z.string(), quantity: z.number(), unit: z.string(),
})

export const purchaseHistory = z.object({
  month: z.string(),
  data: z.array(z.object({
    id: z.uuid(), name: z.string(), quantity: z.number(), unit: z.string(),
    status: z.enum(['comprado', 'entregado']), bought_at: z.string(), bought_by: z.string(),
  })),
})

export const monthlyReport = z.object({
  month: z.string(),
  order_count: z.number(),
  items_without_price: z.number(),
  totals: z.array(amount.extend({ order_count: z.number(), previous_total: z.number(), difference: z.number() })),
  previous: z.object({ month: z.string(), order_count: z.number() }),
  members: z.array(amount.extend({ member_id: z.uuid(), name: z.string(), order_count: z.number() })),
  products: z.array(z.object({
    name: z.string(), unit: z.string(), quantity: z.number(), without_price: z.number(), prices: z.array(amount),
  })),
  delivered: z.array(reportLine),
  in_transit: z.array(reportLine),
})
