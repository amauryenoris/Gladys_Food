import { client } from './browser'

export type Status = 'falta' | 'reservado' | 'comprado' | 'entregado'

export type Item = {
  id: string; name: string; quantity: number; unit: string; urgent: boolean; status: Status
  note?: string | null; created_by_name?: string; claimed_by?: string | null; claimed_by_name?: string | null
}

export type Product = { id: string; name: string; unit: string; default_quantity: number; active?: boolean }

export const STATUS_LABEL: Record<Status, string> = {
  falta: 'Falta', reservado: 'Reservado', comprado: 'Comprado', entregado: 'Llegó',
}

export async function fetchAll<Row>(path: string) {
  let rows: Row[] = []
  let cursor: string | null = null
  do {
    const query: string = cursor ? `?limit=100&cursor=${cursor}` : '?limit=100'
    const page: { data: Row[]; next_cursor: string | null } = await client.api(`${path}${query}`)
    rows = [...rows, ...page.data]
    cursor = page.next_cursor
  } while (cursor)
  return rows
}
