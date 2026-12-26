import { toCsv } from '@/lib/csv'
import { unwrap } from '@/lib/supabase/errors'
import type { Actor } from '@/lib/supabase/user-client'

const CSV_HEADER = [
  'Fecha', 'Tienda', 'Número de pedido', 'Comprador', 'Producto', 'Cantidad', 'Unidad', 'Precio',
  'Moneda', 'Envío', 'Total del pedido', 'Estado',
]

type ExportedOrder = {
  date: string; store_name: string; order_number: string | null; buyer_name: string
  currency: string; shipping_cost: number; total: number
  items: { name: string; quantity: number; unit: string; price: number | null; status: string }[]
}

export async function purchaseHistory({ client }: Actor, month: string) {
  return unwrap(await client.rpc('purchase_history', { p_month: `${month}-01` }))
}

export async function monthlyReport({ client }: Actor, month: string) {
  return unwrap(await client.rpc('monthly_report', { p_month: `${month}-01` }))
}

// Shipping and total go on the first line of each order only, so the columns can be summed.
const toRows = (order: ExportedOrder) =>
  order.items.map((line, index) => [
    order.date, order.store_name, order.order_number, order.buyer_name, line.name, line.quantity, line.unit,
    line.price, order.currency, index ? null : order.shipping_cost, index ? null : order.total, line.status,
  ])

export async function monthlyCsv({ client }: Actor, month: string) {
  const orders = unwrap(await client.rpc('export_orders', { p_month: `${month}-01` })) as ExportedOrder[]
  return toCsv([CSV_HEADER, ...orders.flatMap(toRows)])
}
