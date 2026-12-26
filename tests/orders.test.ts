import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { GET as listOrders } from '@/app/api/v1/orders/route'
import { GET as getOrder, PATCH as editOrder } from '@/app/api/v1/orders/[id]/route'
import { POST as cancelOrder } from '@/app/api/v1/orders/[id]/cancel/route'
import { POST as deliverOrder } from '@/app/api/v1/orders/[id]/deliver/route'
import { POST as claim } from '@/app/api/v1/items/[id]/claim/route'
import { POST as deliverItem } from '@/app/api/v1/items/[id]/deliver/route'
import { POST as release } from '@/app/api/v1/items/[id]/release/route'
import { createCrew } from './crew'
import { activateCode, call, cleanUp, createFamily, directClient } from './helpers'
import { act, addItem, buy, itemById } from './shopping'

let crew: Awaited<ReturnType<typeof createCrew>>
let outsider: string

beforeAll(async () => {
  crew = await createCrew()
  outsider = (await activateCode((await createFamily()).activationCode)).access_token
})
afterAll(cleanUp)

const read = (token: string, id: string) => call(getOrder, { token, method: 'GET', params: { id } })
const edit = (token: string, id: string, body: object) => call(editOrder, { token, method: 'PATCH', params: { id }, body })
const list = (token: string, query = '') => call(listOrders, { token, method: 'GET', query })
const newItem = () => addItem(crew.gestor.token)

describe('registering an order', () => {
  test('buys pending items and keeps a copy of each line', async () => {
    const [first, second] = [await newItem(), await newItem()]

    const created = await buy(crew.miembro.token, [{ item_id: first.id, price: 12.5 }, { item_id: second.id }])

    expect(created.status).toBe(201)
    expect(created.body.order).toMatchObject({ status: 'comprado', buyer_name: 'Tío', total: 20, currency: 'USD' })
    expect(created.body.order.items.map((line: { name: string }) => line.name).sort()).toEqual([first.name, second.name].sort())
    expect(await itemById(crew.gestor.token, first.id)).toMatchObject({ status: 'comprado', claimed_by: crew.miembro.id })
  })

  test('accepts an item the buyer reserved, not one reserved by someone else', async () => {
    const item = await newItem()
    await act(claim, crew.gestor.token, item.id)

    const byOther = await buy(crew.miembro.token, [{ item_id: item.id }])
    const byClaimer = await buy(crew.gestor.token, [{ item_id: item.id }])

    expect([byOther.status, byClaimer.status]).toEqual([409, 201])
    expect(byOther.body.error.message).toContain('Mamá')
  })

  test('two simultaneous orders for one item: only one wins', async () => {
    const item = await newItem()

    const results = await Promise.all([crew.miembro, crew.admin].map((person) => buy(person.token, [{ item_id: item.id }])))

    expect(results.map((result) => result.status).sort()).toEqual([201, 409])
  })

  test('one unavailable item cancels the whole order', async () => {
    const [free, taken] = [await newItem(), await newItem()]
    await buy(crew.gestor.token, [{ item_id: taken.id }])

    const result = await buy(crew.gestor.token, [{ item_id: free.id }, { item_id: taken.id }])

    expect(result.status).toBe(409)
    expect((await itemById(crew.gestor.token, free.id)).status).toBe('falta')
  })

  test('the colaborador and another family cannot buy', async () => {
    const item = await newItem()

    const results = [await buy(crew.colaborador.token, [{ item_id: item.id }]), await buy(outsider, [{ item_id: item.id }])]

    expect(results.map((result) => result.status)).toEqual([403, 404])
  })

  test('rejects bad input', async () => {
    const item = await newItem()
    const line = { item_id: item.id }

    const results = [
      await buy(crew.gestor.token, []),
      await buy(crew.gestor.token, [line, line]),
      await buy(crew.gestor.token, [line], { total: 10.001 }),
      await buy(crew.gestor.token, [line], { total: 5, shipping_cost: 6 }),
      await buy(crew.gestor.token, [line], { currency: 'usd' }),
      await buy(crew.gestor.token, [line], { store_url: 'javascript:alert(1)' }),
    ]

    expect(results.map((result) => result.status)).toEqual([400, 400, 400, 400, 400, 400])
  })
})

describe('reading orders', () => {
  test('lists by month in the family timezone, newest first, with a cursor', async () => {
    const at = async (purchased_at: string) =>
      (await buy(crew.gestor.token, [{ item_id: (await newItem()).id }], { purchased_at })).body.order.id
    const lastNight = await at('2025-04-01T03:00:00Z')
    const midMonth = await at('2025-03-10T12:00:00Z')
    await at('2025-04-01T05:00:00Z')

    const first = await list(crew.miembro.token, '?month=2025-03&limit=1')
    const second = await list(crew.miembro.token, `?month=2025-03&limit=1&cursor=${first.body.next_cursor}`)

    expect([first.body.data[0].id, second.body.data[0].id]).toEqual([lastNight, midMonth])
    expect(second.body.next_cursor).toBeNull()
  })

  test('the colaborador sees nothing and another family gets 404', async () => {
    const { body } = await buy(crew.gestor.token, [{ item_id: (await newItem()).id }])

    const results = [
      await list(crew.colaborador.token),
      await read(crew.colaborador.token, body.order.id),
      await read(outsider, body.order.id),
      await read(crew.miembro.token, body.order.id),
    ]
    const direct = directClient(crew.colaborador.token)
    const rpc = await direct.rpc('get_order', { p_order_id: body.order.id })
    const table = await direct.from('orders').select('id')

    expect(results.map((result) => result.status)).toEqual([403, 403, 404, 200])
    expect(rpc.error).not.toBeNull()
    expect(table.data ?? []).toHaveLength(0)
  })
})

describe('editing, cancelling and delivering', () => {
  test('a miembro changes only their own orders', async () => {
    const mine = (await buy(crew.miembro.token, [{ item_id: (await newItem()).id }])).body.order.id
    const theirs = (await buy(crew.gestor.token, [{ item_id: (await newItem()).id }])).body.order.id

    const results = [
      await edit(crew.miembro.token, theirs, { total: 1 }),
      await act(cancelOrder, crew.miembro.token, theirs),
      await edit(crew.miembro.token, mine, { total: 31.25, note: 'Corregido' }),
      await act(cancelOrder, crew.miembro.token, mine),
    ]

    expect(results.map((result) => result.status)).toEqual([403, 403, 200, 200])
    expect(results[2].body.order).toMatchObject({ total: 31.25, note: 'Corregido' })
  })

  test('corrects line prices and rejects impossible changes', async () => {
    const item = await newItem()
    const { body } = await buy(crew.gestor.token, [{ item_id: item.id, price: 3 }])

    const fixed = await edit(crew.gestor.token, body.order.id, { items: [{ item_id: item.id, price: 4 }] })
    const results = [
      await edit(crew.gestor.token, body.order.id, { shipping_cost: 500 }),
      await edit(crew.gestor.token, body.order.id, {}),
      await edit(crew.gestor.token, body.order.id, { items: [{ item_id: crew.gestor.id, price: 4 }] }),
    ]

    expect(fixed.body.order.items[0].price).toBe(4)
    expect(results.map((result) => result.status)).toEqual([400, 400, 404])
  })

  test('cancelling returns only the undelivered items to falta', async () => {
    const [arrived, pending] = [await newItem(), await newItem()]
    const { body } = await buy(crew.gestor.token, [{ item_id: arrived.id }, { item_id: pending.id }])
    await act(deliverItem, crew.gestor.token, arrived.id)

    const cancelled = await act(cancelOrder, crew.gestor.token, body.order.id)
    const again = await act(cancelOrder, crew.gestor.token, body.order.id)
    const edited = await edit(crew.gestor.token, body.order.id, { total: 1 })

    expect([cancelled.status, again.status, edited.status]).toEqual([200, 409, 409])
    expect((await itemById(crew.gestor.token, arrived.id)).status).toBe('entregado')
    expect(await itemById(crew.gestor.token, pending.id)).toMatchObject({ status: 'falta', claimed_by: null })
    expect((await buy(crew.miembro.token, [{ item_id: pending.id }])).status).toBe(201)
  })

  test('an item inside an order goes back only by cancelling the order', async () => {
    const item = await newItem()
    await buy(crew.gestor.token, [{ item_id: item.id }])

    expect((await act(release, crew.gestor.token, item.id)).status).toBe(409)
  })

  test('only admin and gestor deliver a whole order', async () => {
    const item = await newItem()
    const { body } = await buy(crew.miembro.token, [{ item_id: item.id }])

    const byMiembro = await act(deliverOrder, crew.miembro.token, body.order.id)
    const byGestor = await act(deliverOrder, crew.gestor.token, body.order.id)
    const again = await act(deliverOrder, crew.gestor.token, body.order.id)

    expect([byMiembro.status, byGestor.status, again.status]).toEqual([403, 200, 409])
    expect(byGestor.body.order.status).toBe('entregado')
    expect((await itemById(crew.gestor.token, item.id)).status).toBe('entregado')
  })

  test('delivering the last two items at once completes the order', async () => {
    const items = [await newItem(), await newItem()]
    const { body } = await buy(crew.gestor.token, items.map((item) => ({ item_id: item.id })))

    await Promise.all(items.map((item) => act(deliverItem, crew.gestor.token, item.id)))

    expect((await read(crew.gestor.token, body.order.id)).body.order.status).toBe('entregado')
  })
})
