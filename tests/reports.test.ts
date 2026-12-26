import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { POST as cancelOrder } from '@/app/api/v1/orders/[id]/cancel/route'
import { POST as deliverItem } from '@/app/api/v1/items/[id]/deliver/route'
import { GET as monthly } from '@/app/api/v1/reports/monthly/route'
import { GET as monthlyCsv } from '@/app/api/v1/reports/monthly.csv/route'
import { createCrew } from './crew'
import { call, cleanUp, directClient } from './helpers'
import { act, addItem, buy } from './shopping'

let crew: Awaited<ReturnType<typeof createCrew>>

const report = (token: string, month: string) => call(monthly, { token, method: 'GET', query: `?month=${month}` })

async function order(token: string, lines: { name: string; quantity?: number; unit?: string; price?: number }[], fields: object) {
  const items = []
  for (const { price, ...line } of lines) {
    items.push({ item_id: (await addItem(crew.gestor.token, line)).id, price })
  }
  return (await buy(token, items, fields)).body.order
}

// January 2025 holds the data; December 2024 is the month it is compared with.
beforeAll(async () => {
  crew = await createCrew()
  await order(crew.gestor.token, [{ name: 'Arroz', quantity: 2, price: 10 }], { total: 15, shipping_cost: 5, purchased_at: '2024-12-15T12:00:00Z' })
  const rice = await order(crew.gestor.token, [{ name: 'Arroz', quantity: 2, price: 10 }, { name: '=HYPERLINK("x")' }],
    { total: 30.1, store_name: '+Tienda, "La 1"', purchased_at: '2025-01-05T12:00:00Z' })
  await order(crew.miembro.token, [{ name: 'arroz', quantity: 3 }, { name: 'Arroz', unit: 'bolsa', price: 8 }],
    { total: 20.2, purchased_at: '2025-02-01T04:59:00Z' })
  await order(crew.miembro.token, [{ name: 'Café', price: 7 }], { total: 7, currency: 'EUR', purchased_at: '2025-01-20T12:00:00Z' })
  const cancelled = await order(crew.gestor.token, [{ name: 'Aceite' }], { total: 99, purchased_at: '2025-01-21T12:00:00Z' })
  await act(cancelOrder, crew.gestor.token, cancelled.id)
  await act(deliverItem, crew.gestor.token, rice.items.find((line: { name: string }) => line.name === 'Arroz').item_id)
})
afterAll(cleanUp)

describe('monthly report', () => {
  test('totals each currency apart, skips cancelled orders and uses the family timezone', async () => {
    const { status, body } = await report(crew.miembro.token, '2025-01')

    expect(status).toBe(200)
    expect(body).toMatchObject({ month: '2025-01', order_count: 3, items_without_price: 2 })
    expect(body.totals).toEqual([
      { currency: 'EUR', total: 7, order_count: 1, previous_total: 0, difference: 7 },
      { currency: 'USD', total: 50.3, order_count: 2, previous_total: 15, difference: 35.3 },
    ])
    expect(body.previous).toEqual({ month: '2024-12', order_count: 1 })
  })

  test('groups quantities only by the same product and unit', async () => {
    const { body } = await report(crew.gestor.token, '2025-01')
    const rice = body.products.filter((product: { name: string }) => product.name.toLowerCase() === 'arroz')

    expect(rice.map(({ unit, quantity, without_price, prices }: Record<string, unknown>) => ({ unit, quantity, without_price, prices }))).toEqual([
      { unit: 'bolsa', quantity: 1, without_price: 0, prices: [{ currency: 'USD', total: 8 }] },
      { unit: 'libra', quantity: 5, without_price: 1, prices: [{ currency: 'USD', total: 10 }] },
    ])
  })

  test('splits spending by member and shows what arrived', async () => {
    const { body } = await report(crew.gestor.token, '2025-01')

    expect(body.members.map(({ name, currency, total }: Record<string, unknown>) => ({ name, currency, total }))).toEqual([
      { name: 'Mamá', currency: 'USD', total: 30.1 },
      { name: 'Tío', currency: 'EUR', total: 7 },
      { name: 'Tío', currency: 'USD', total: 20.2 },
    ])
    expect(body.delivered.map((line: { name: string }) => line.name)).toEqual(['Arroz'])
    expect(body.in_transit).toHaveLength(4)
  })

  test('an empty month still compares with the previous one', async () => {
    const { body } = await report(crew.gestor.token, '2025-03')

    expect(body).toMatchObject({ order_count: 0, products: [], members: [] })
    expect(body.totals).toEqual([])
  })

  test('the colaborador cannot read it, not even straight against Supabase', async () => {
    const viaApi = await report(crew.colaborador.token, '2025-01')
    const direct = await directClient(crew.colaborador.token).rpc('monthly_report', { p_month: '2025-01-01' })
    const invalid = await report(crew.gestor.token, '2025-13')

    expect([viaApi.status, invalid.status]).toEqual([403, 400])
    expect(direct.error).not.toBeNull()
  })

  test('downloads a CSV with formulas neutralized', async () => {
    const download = (token: string) =>
      monthlyCsv(new Request('http://test.local/?month=2025-01', { headers: { authorization: `Bearer ${token}` } }), {} as never)

    const response = await download(crew.miembro.token)
    const rows = (await response.text()).trim().split('\r\n')

    expect((await download(crew.colaborador.token)).status).toBe(403)
    expect(response.headers.get('content-type')).toContain('text/csv')
    expect(response.headers.get('content-disposition')).toContain('resumen-2025-01.csv')
    expect(rows).toHaveLength(6)
    expect(rows.join('\n')).toContain('"\'=HYPERLINK(""x"")"')
    expect(rows.join('\n')).toContain('"\'+Tienda, ""La 1"""')
    expect(rows.join('\n')).toContain('"2025-01-31"')
  })
})
