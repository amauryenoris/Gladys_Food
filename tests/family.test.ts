import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { GET as me } from '@/app/api/v1/me/route'
import { GET as listMembers } from '@/app/api/v1/members/route'
import { DELETE as removeMember, PATCH as editMember } from '@/app/api/v1/members/[id]/route'
import { GET as listProducts, POST as addProduct } from '@/app/api/v1/products/route'
import { PATCH as editProduct } from '@/app/api/v1/products/[id]/route'
import { createCrew } from './crew'
import { call, cleanUp } from './helpers'

let crew: Awaited<ReturnType<typeof createCrew>>

beforeAll(async () => {
  crew = await createCrew()
})
afterAll(cleanUp)

const get = (handler: typeof listMembers, token: string, query = '') => call(handler, { token, method: 'GET', query })
const patch = (token: string, id: string, body: object) => call(editMember, { token, params: { id }, body })
const remove = (token: string, id: string) => call(removeMember, { token, params: { id } })

describe('members', () => {
  test('everyone but the colaborador lists the family', async () => {
    const byMiembro = await get(listMembers, crew.miembro.token)
    const byColaborador = await get(listMembers, crew.colaborador.token)

    expect(byMiembro.body.data).toHaveLength(4)
    expect(byColaborador.status).toBe(403)
  })

  test('only an admin changes a role', async () => {
    const byGestor = await patch(crew.gestor.token, crew.miembro.id, { role: 'gestor' })
    const byAdmin = await patch(crew.admin.token, crew.miembro.id, { role: 'miembro', display_name: 'Tío Juan' })

    expect([byGestor.status, byAdmin.status]).toEqual([403, 200])
    expect(byAdmin.body.member.display_name).toBe('Tío Juan')
  })

  test('the last admin cannot be demoted or removed', async () => {
    const demoted = await patch(crew.admin.token, crew.admin.id, { role: 'miembro' })
    const removed = await remove(crew.admin.token, crew.admin.id)

    expect([demoted.status, removed.status]).toEqual([409, 409])
  })

  test('a removed member loses access at once', async () => {
    const byGestor = await remove(crew.gestor.token, crew.miembro.id)
    const byAdmin = await remove(crew.admin.token, crew.miembro.id)
    const afterwards = await get(me, crew.miembro.token)
    const members = await get(listMembers, crew.admin.token)

    expect([byGestor.status, byAdmin.status, afterwards.status]).toEqual([403, 204, 401])
    expect(members.body.data).toHaveLength(3)
  })
})

describe('products', () => {
  test('a new family starts with the catalog, without links for the colaborador', async () => {
    const full = await get(listProducts, crew.gestor.token)
    const limited = await get(listProducts, crew.colaborador.token)

    expect(full.body.data).toHaveLength(12)
    expect(limited.body.data).toHaveLength(12)
    expect(limited.body.data.every((product: object) => !('store_url' in product))).toBe(true)
  })

  test('paginates by name', async () => {
    const first = await get(listProducts, crew.gestor.token, '?limit=5')
    const second = await get(listProducts, crew.gestor.token, `?limit=50&cursor=${first.body.next_cursor}`)

    expect(first.body.data).toHaveLength(5)
    expect(second.body.data).toHaveLength(7)
    expect(second.body.next_cursor).toBeNull()
  })

  test('gestor adds and edits; colaborador cannot; links must be web links', async () => {
    const body = { name: 'Yuca', unit: 'libra', store_url: 'https://tienda.example/yuca' }
    const create = (token: string, value: object = body) => call(addProduct, { token, body: value })

    const byColaborador = await create(crew.colaborador.token)
    const unsafe = await create(crew.gestor.token, { ...body, store_url: 'javascript:alert(1)' })
    const created = await create(crew.gestor.token)
    const edited = await call(editProduct, { token: crew.gestor.token, params: { id: created.body.product.id }, body: { active: false } })
    const limited = await get(listProducts, crew.colaborador.token)

    expect([byColaborador.status, unsafe.status, created.status, edited.status]).toEqual([403, 400, 201, 200])
    expect(limited.body.data).toHaveLength(12)
  })
})
