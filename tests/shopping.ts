import { randomUUID } from 'node:crypto'
import { GET as listItems, POST as createItem } from '@/app/api/v1/items/route'
import { POST as createOrder } from '@/app/api/v1/orders/route'
import { call } from './helpers'

export async function addItem(token: string, fields: object = {}) {
  const body = { name: `Item ${randomUUID().slice(0, 8)}`, quantity: 1, unit: 'libra', ...fields }
  return (await call(createItem, { token, body })).body.item as { id: string; name: string }
}

export const buy = (token: string, items: object[], fields: object = {}) =>
  call(createOrder, { token, body: { store_name: 'Tienda', total: 20, items, ...fields } })

export const act = (handler: Parameters<typeof call>[0], token: string, id: string) =>
  call(handler, { token, params: { id } })

export async function itemById(token: string, id: string) {
  for (const status of ['falta', 'reservado', 'comprado', 'entregado']) {
    const { body } = await call(listItems, { token, method: 'GET', query: `?limit=100&status=${status}` })
    const found = body.data.find((item: { id: string }) => item.id === id)
    if (found) return found
  }
}
