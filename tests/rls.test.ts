import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { POST as createMember } from '@/app/api/v1/members/route'
import { adminClient } from '@/lib/server/pin/admin'
import { activateCode, call, cleanUp, createFamily, directClient } from './helpers'

type Family = Awaited<ReturnType<typeof createFamily>>
let ours: Family
let theirs: Family
let theirItemId: string
const tokens: Record<string, string> = {}
const ids: Record<string, string> = {}

async function seedOrder(family: Family) {
  const admin = adminClient()
  const item = await admin.from('items').insert({
    family_id: family.familyId, name: 'Arroz', quantity: 1, unit: 'libra', created_by: family.memberId,
  }).select('id').single()
  const order = await admin.from('orders').insert({
    family_id: family.familyId, buyer_id: family.memberId, store_name: 'Tienda', total: 10,
  }).select('id').single()
  await admin.from('order_items').insert({
    order_id: order.data!.id, item_id: item.data!.id, name: 'Arroz', quantity: 1, unit: 'libra', price: 10,
  })
  return item.data!.id as string
}

beforeAll(async () => {
  ours = await createFamily()
  theirs = await createFamily()
  await seedOrder(ours)
  theirItemId = await seedOrder(theirs)

  tokens.admin = (await activateCode(ours.activationCode)).access_token
  ids.admin = ours.memberId
  for (const role of ['miembro', 'colaborador']) {
    const created = await call(createMember, { token: tokens.admin, body: { display_name: role, role } })
    tokens[role] = (await activateCode(created.body.activation_code)).access_token
    ids[role] = created.body.member.id
  }
})
afterAll(cleanUp)

const newItem = (familyId: string, createdBy: string) => ({
  family_id: familyId, name: 'Café', quantity: 1, unit: 'paquete', created_by: createdBy,
})

describe('family isolation, straight against Supabase', () => {
  test('a family only reads its own rows', async () => {
    for (const table of ['members', 'products', 'items', 'orders']) {
      const { data } = await directClient(tokens.admin).from(table).select('family_id')

      expect(data!.length, table).toBeGreaterThan(0)
      expect(data!.every((row) => row.family_id === ours.familyId), table).toBe(true)
    }
  })

  test('a family cannot change or add rows of another', async () => {
    const client = directClient(tokens.admin)

    const updated = await client.from('items').update({ name: 'Robado' }).eq('id', theirItemId).select()
    const deleted = await client.from('items').delete().eq('id', theirItemId).select()
    const inserted = await client.from('items').insert(newItem(theirs.familyId, ids.admin))

    expect([updated.data, deleted.data]).toEqual([[], []])
    expect(inserted.error).not.toBeNull()
  })
})

describe('colaborador, straight against Supabase', () => {
  test('cannot read items, orders, prices or the catalog', async () => {
    for (const table of ['items', 'orders', 'order_items', 'products']) {
      const { data } = await directClient(tokens.colaborador).from(table).select('*')

      expect(data, table).toEqual([])
    }
  })

  test('only sees their own member row', async () => {
    const { data } = await directClient(tokens.colaborador).from('members').select('id')

    expect(data).toEqual([{ id: ids.colaborador }])
  })

  test('cannot write tables or call the access functions', async () => {
    const client = directClient(tokens.colaborador)

    const inserted = await client.from('items').insert(newItem(ours.familyId, ids.colaborador))
    const promoted = await client.from('members').update({ role: 'admin' }).eq('id', ids.colaborador)
    const reset = await client.rpc('reset_member_access', {
      p_actor_user_id: null, p_member_id: ids.admin, p_new_user_id: randomUUID(),
      p_code_hash: 'x', p_expires_at: new Date().toISOString(),
    })

    expect([inserted.error, promoted.error, reset.error].every(Boolean)).toBe(true)
  })
})

describe('miembro and everyone else', () => {
  test('a miembro cannot add items', async () => {
    const { error } = await directClient(tokens.miembro).from('items').insert(newItem(ours.familyId, ids.miembro))

    expect(error).not.toBeNull()
  })

  test('not even an admin changes an item status directly', async () => {
    const { error } = await directClient(tokens.admin).from('items').update({ status: 'entregado' }).eq('family_id', ours.familyId)

    expect(error).not.toBeNull()
  })

  test('nobody can sign up by calling Supabase', async () => {
    const { error } = await directClient().auth.signUp({ email: `${randomUUID()}@members.gladys.invalid`, password: randomUUID() })

    expect(error).not.toBeNull()
  })
})
