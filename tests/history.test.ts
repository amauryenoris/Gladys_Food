import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { POST as buy } from '@/app/api/v1/items/[id]/buy/route'
import { POST as claim } from '@/app/api/v1/items/[id]/claim/route'
import { POST as deliver } from '@/app/api/v1/items/[id]/deliver/route'
import { GET as history } from '@/app/api/v1/reports/history/route'
import { adminClient } from '@/lib/server/pin/admin'
import { createCrew } from './crew'
import { call, cleanUp, directClient } from './helpers'
import { act, addItem } from './shopping'

let crew: Awaited<ReturnType<typeof createCrew>>

beforeAll(async () => {
  crew = await createCrew()
})
afterAll(cleanUp)

const read = (token: string, month: string) => call(history, { token, method: 'GET', query: `?month=${month}` })
const names = async (month: string) => (await read(crew.miembro.token, month)).body.data.map((row: { name: string }) => row.name)
const newItem = (name: string) => addItem(crew.gestor.token, { name })
const dateOf = (id: string, claimed_at: string) => adminClient().from('items').update({ claimed_at }).eq('id', id)

describe('purchase history', () => {
  test('lists what was bought, by whom and whether it arrived, without prices', async () => {
    const [bought, arrived] = [await newItem('Arroz'), await newItem('Aceite')]
    await newItem('Pendiente')
    const reserved = await newItem('Reservado')
    await act(claim, crew.miembro.token, reserved.id)
    await act(buy, crew.miembro.token, bought.id)
    await act(buy, crew.gestor.token, arrived.id)
    await act(deliver, crew.gestor.token, arrived.id)
    await dateOf(bought.id, '2025-05-02T12:00:00Z')
    await dateOf(arrived.id, '2025-05-20T12:00:00Z')

    const { status, body } = await read(crew.miembro.token, '2025-05')

    expect(status).toBe(200)
    expect(body.month).toBe('2025-05')
    expect(body.data).toEqual([
      expect.objectContaining({ name: 'Aceite', bought_by: 'Mamá', status: 'entregado' }),
      expect.objectContaining({ name: 'Arroz', bought_by: 'Tío', status: 'comprado' }),
    ])
    expect(Object.keys(body.data[0]).sort()).toEqual(['bought_at', 'bought_by', 'id', 'name', 'quantity', 'status', 'unit'])
  })

  test('the month follows the family timezone', async () => {
    const item = await newItem('Última noche')
    await act(buy, crew.gestor.token, item.id)
    await dateOf(item.id, '2025-09-01T03:00:00Z')

    expect([await names('2025-08'), await names('2025-09')]).toEqual([['Última noche'], []])
  })

  test('the date is the day it was bought, not the day it was reserved', async () => {
    const item = await newItem('Guardado')
    await act(claim, crew.miembro.token, item.id)
    await dateOf(item.id, '2025-01-10T12:00:00Z')
    await act(buy, crew.miembro.token, item.id)

    expect(await names('2025-01')).toEqual([])
  })

  test('the colaborador cannot read it and the month is validated', async () => {
    const viaApi = await read(crew.colaborador.token, '2025-05')
    const direct = await directClient(crew.colaborador.token).rpc('purchase_history', { p_month: '2025-05-01' })
    const invalid = await read(crew.gestor.token, 'mayo')

    expect([viaApi.status, invalid.status]).toEqual([403, 400])
    expect(direct.error).not.toBeNull()
  })
})
