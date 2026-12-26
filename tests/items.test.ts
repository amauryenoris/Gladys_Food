import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { GET as listItems, POST as addItem } from '@/app/api/v1/items/route'
import { DELETE as removeItem, PATCH as editItem } from '@/app/api/v1/items/[id]/route'
import { POST as buy } from '@/app/api/v1/items/[id]/buy/route'
import { POST as claim } from '@/app/api/v1/items/[id]/claim/route'
import { POST as deliver } from '@/app/api/v1/items/[id]/deliver/route'
import { POST as release } from '@/app/api/v1/items/[id]/release/route'
import { POST as reorder } from '@/app/api/v1/items/[id]/reorder/route'
import { adminClient } from '@/lib/server/pin/admin'
import { createCrew } from './crew'
import { call, cleanUp, directClient } from './helpers'

let crew: Awaited<ReturnType<typeof createCrew>>
let other: Awaited<ReturnType<typeof createCrew>>['admin']

beforeAll(async () => {
  crew = await createCrew()
  const { createFamily, activateCode } = await import('./helpers')
  const family = await createFamily()
  other = { id: family.memberId, token: (await activateCode(family.activationCode)).access_token }
})
afterAll(cleanUp)

const add = (token: string, body: object = {}, key?: string) =>
  call(addItem, { token, body: { name: `Item ${randomUUID().slice(0, 8)}`, quantity: 1, unit: 'libra', ...body }, headers: key ? { 'idempotency-key': key } : {} })
const act = (handler: typeof claim, token: string, id: string) => call(handler, { token, params: { id } })
const list = (token: string, query = '') => call(listItems, { token, method: 'GET', query })
const markBought = (id: string) => adminClient().from('items').update({ status: 'comprado' }).eq('id', id)

describe('adding and listing', () => {
  test('admin, gestor and colaborador add; a miembro cannot', async () => {
    const results = await Promise.all([crew.admin, crew.gestor, crew.colaborador, crew.miembro].map((person) => add(person.token)))

    expect(results.map((result) => result.status)).toEqual([201, 201, 201, 403])
  })

  test('the same Idempotency-Key creates one item', async () => {
    const key = randomUUID()

    const first = await add(crew.colaborador.token, { name: 'Sin conexión' }, key)
    const retry = await add(crew.colaborador.token, { name: 'Sin conexión' }, key)
    const { data } = await adminClient().from('items').select('id').eq('family_id', crew.familyId).eq('name', 'Sin conexión')

    expect([first.status, retry.status]).toEqual([201, 200])
    expect(retry.body.item.id).toBe(first.body.item.id)
    expect(data).toHaveLength(1)
  })

  test('warns when the product is already on the list', async () => {
    const first = await add(crew.gestor.token, { name: 'Malanga' })
    const second = await add(crew.gestor.token, { name: '  malanga ' })

    expect([first.body.already_listed, second.body.already_listed]).toEqual([false, true])
  })

  test('the colaborador gets only the allowed fields', async () => {
    const created = await add(crew.colaborador.token)
    const listed = await list(crew.colaborador.token)
    const allowed = ['id', 'name', 'quantity', 'unit', 'urgent', 'status']

    expect(Object.keys(created.body.item).sort()).toEqual([...allowed].sort())
    expect(listed.body.data.every((item: object) => Object.keys(item).every((key) => allowed.includes(key)))).toBe(true)
  })

  test('the gestor sees who added each item', async () => {
    const created = await add(crew.colaborador.token)
    const listed = await list(crew.gestor.token)
    const found = listed.body.data.find((item: { id: string }) => item.id === created.body.item.id)

    expect(found.created_by_name).toBe('Prima')
  })

  test('paginates with urgent items first and no repeats', async () => {
    const urgent = await add(crew.gestor.token, { urgent: true })

    const first = await list(crew.gestor.token, '?limit=2&status=falta')
    const second = await list(crew.gestor.token, `?limit=2&status=falta&cursor=${first.body.next_cursor}`)
    const ids = [...first.body.data, ...second.body.data].map((item: { id: string }) => item.id)

    expect(first.body.data[0].id).toBe(urgent.body.item.id)
    expect(new Set(ids).size).toBe(4)
  })

  test('rejects bad input, cursor and key', async () => {
    const results = [
      await add(crew.gestor.token, { quantity: 0 }),
      await list(crew.gestor.token, '?cursor=nope'),
      await add(crew.gestor.token, {}, 'not-a-uuid'),
    ]

    expect(results.map((result) => result.status)).toEqual([400, 400, 400])
  })
})

describe('filters and missing rows', () => {
  test('delivered items are hidden unless asked for, and never shown to the colaborador', async () => {
    const { body } = await add(crew.gestor.token, { name: 'Entregado' })
    await markBought(body.item.id)
    await act(deliver, crew.gestor.token, body.item.id)
    const has = async (token: string, query: string) =>
      (await list(token, query)).body.data.some((item: { id: string }) => item.id === body.item.id)

    expect([
      await has(crew.gestor.token, '?limit=100'),
      await has(crew.gestor.token, '?limit=100&status=entregado'),
      await has(crew.colaborador.token, '?limit=100&status=entregado'),
    ]).toEqual([false, true, false])
  })

  test('unknown items and unknown catalog products are rejected', async () => {
    const missing = randomUUID()

    const results = [
      await act(claim, crew.gestor.token, missing),
      await act(removeItem, crew.gestor.token, missing),
      await act(claim, crew.gestor.token, 'not-a-uuid'),
      await add(crew.gestor.token, { product_id: missing }),
    ]

    expect(results.map((result) => result.status)).toEqual([404, 404, 400, 400])
  })
})

describe('editing and deleting', () => {
  test('only admin and gestor edit', async () => {
    const { body } = await add(crew.colaborador.token)
    const edit = (token: string) => call(editItem, { token, params: { id: body.item.id }, body: { quantity: 3 } })

    const results = [await edit(crew.colaborador.token), await edit(crew.miembro.token), await edit(crew.gestor.token), await edit(other.token)]

    expect(results.map((result) => result.status)).toEqual([403, 403, 200, 404])
    expect(results[2].body.item.quantity).toBe(3)
  })

  test('only an item in falta can be deleted', async () => {
    const pending = await add(crew.gestor.token)
    const bought = await add(crew.gestor.token)
    await markBought(bought.body.item.id)

    const results = [
      await act(removeItem, crew.colaborador.token, pending.body.item.id),
      await act(removeItem, crew.gestor.token, bought.body.item.id),
      await act(removeItem, crew.gestor.token, pending.body.item.id),
    ]

    expect(results.map((result) => result.status)).toEqual([403, 409, 204])
  })
})

describe('claiming', () => {
  test('two simultaneous claims: only one wins, the other learns who has it', async () => {
    const { body } = await add(crew.gestor.token)

    const results = await Promise.all([act(claim, crew.miembro.token, body.item.id), act(claim, crew.admin.token, body.item.id)])
    const loser = results.find((result) => result.status === 409)

    expect(results.map((result) => result.status).sort()).toEqual([200, 409])
    expect(loser!.body.error.message).toMatch(/Tío|Admin/)
  })

  test('only the claimer, gestor or admin release it', async () => {
    const { body } = await add(crew.gestor.token)
    await act(claim, crew.gestor.token, body.item.id)

    const byMiembro = await act(release, crew.miembro.token, body.item.id)
    const byAdmin = await act(release, crew.admin.token, body.item.id)
    const again = await act(release, crew.admin.token, body.item.id)

    expect([byMiembro.status, byAdmin.status, again.status]).toEqual([403, 200, 409])
    expect(byAdmin.body.item.status).toBe('falta')
  })

  test('the colaborador cannot claim, release, deliver or reorder', async () => {
    const { body } = await add(crew.colaborador.token)

    for (const handler of [claim, release, deliver, reorder]) {
      expect((await act(handler, crew.colaborador.token, body.item.id)).status).toBe(403)
    }
  })

  test('another family cannot claim it, not even straight against Supabase', async () => {
    const { body } = await add(crew.gestor.token)

    const viaApi = await act(claim, other.token, body.item.id)
    const direct = await directClient(other.token).rpc('claim_item', { p_item_id: body.item.id })

    expect(viaApi.status).toBe(404)
    expect(direct.error).not.toBeNull()
  })
})

describe('marking as bought', () => {
  test('buys a pending item or one you reserved, without registering an order', async () => {
    const [free, mine] = [await add(crew.gestor.token), await add(crew.gestor.token)]
    await act(claim, crew.miembro.token, mine.body.item.id)

    const results = [await act(buy, crew.miembro.token, free.body.item.id), await act(buy, crew.miembro.token, mine.body.item.id)]

    expect(results.map((result) => [result.status, result.body.item.status, result.body.item.claimed_by]))
      .toEqual([[200, 'comprado', crew.miembro.id], [200, 'comprado', crew.miembro.id]])
  })

  test('not one reserved by someone else, not twice, and never the colaborador', async () => {
    const { body } = await add(crew.colaborador.token)
    await act(claim, crew.gestor.token, body.item.id)

    const results = [
      await act(buy, crew.miembro.token, body.item.id),
      await act(buy, crew.colaborador.token, body.item.id),
      await act(buy, other.token, body.item.id),
      await act(buy, crew.gestor.token, body.item.id),
      await act(buy, crew.gestor.token, body.item.id),
    ]

    expect(results.map((result) => result.status)).toEqual([409, 403, 404, 200, 409])
  })

  test('the buyer or a manager undoes a purchase marked by mistake', async () => {
    const { body } = await add(crew.gestor.token)
    await act(buy, crew.gestor.token, body.item.id)

    const byOther = await act(release, crew.miembro.token, body.item.id)
    const byBuyer = await act(release, crew.gestor.token, body.item.id)

    expect([byOther.status, byBuyer.status]).toEqual([403, 200])
    expect(byBuyer.body.item).toMatchObject({ status: 'falta', claimed_by: null })
  })

  test('a delivered item cannot be undone', async () => {
    const { body } = await add(crew.gestor.token)
    await act(buy, crew.gestor.token, body.item.id)
    await act(deliver, crew.gestor.token, body.item.id)

    expect((await act(release, crew.gestor.token, body.item.id)).status).toBe(409)
  })
})

describe('delivery and reorder', () => {
  test('gestor confirms a bought item; a miembro cannot', async () => {
    const { body } = await add(crew.gestor.token)
    const early = await act(deliver, crew.gestor.token, body.item.id)
    await markBought(body.item.id)

    const byMiembro = await act(deliver, crew.miembro.token, body.item.id)
    const byGestor = await act(deliver, crew.gestor.token, body.item.id)

    expect([early.status, byMiembro.status, byGestor.status]).toEqual([409, 403, 200])
    expect(byGestor.body.item.status).toBe('entregado')
  })

  test('reorder creates a new item and keeps the old one', async () => {
    const { body } = await add(crew.gestor.token, { name: 'Harina' })
    await markBought(body.item.id)

    const again = await act(reorder, crew.gestor.token, body.item.id)
    const { data } = await adminClient().from('items').select('status').eq('family_id', crew.familyId).eq('name', 'Harina')

    expect(again.status).toBe(201)
    expect(again.body.item.id).not.toBe(body.item.id)
    expect(data!.map((row) => row.status).sort()).toEqual(['comprado', 'falta'])
  })
})
