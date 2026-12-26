'use client'

import { useCallback, useState } from 'react'
import type { z } from 'zod'
import type { purchaseHistory } from '@/lib/schemas/reports'
import { client } from '@/lib/web/browser'
import type { Role } from '@/lib/web/client'
import { dayLabel, dayOf, monthLabel, shiftMonth } from '@/lib/web/format'
import { STATUS_LABEL } from '@/lib/web/items'
import { Shell, type Fail } from '../_components/shell'
import { Button, Notice, Title } from '../_components/ui'
import { useLoad } from '../_components/use-load'

const ROLES: Role[] = ['admin', 'gestor', 'miembro']

type History = z.infer<typeof purchaseHistory>

function MonthPicker({ month, onChange }: { month: string; onChange: (month: string) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Button look="plain" aria-label="Mes anterior" onClick={() => onChange(shiftMonth(month, -1))}>‹</Button>
      <p className="grow text-center font-semibold first-letter:uppercase">{monthLabel(month)}</p>
      <Button look="plain" aria-label="Mes siguiente" onClick={() => onChange(shiftMonth(month, 1))}>›</Button>
    </div>
  )
}

const countByBuyer = (rows: History['data']) =>
  [...new Set(rows.map((row) => row.bought_by))]
    .map((name) => `${name}: ${rows.filter((row) => row.bought_by === name).length}`)
    .join(' · ')

function Purchases({ rows }: { rows: History['data'] }) {
  return (
    <>
      <p className="text-soft">{countByBuyer(rows)}</p>
      <ul className="sheet">
        {rows.map((row) => (
          <li key={row.id}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-xl font-semibold">{row.name}</p>
              <p className="shrink-0 tabular-nums text-soft">{row.quantity} {row.unit}</p>
            </div>
            <p className={`font-semibold ${row.status === 'entregado' ? 'text-leaf' : 'text-soft'}`}>{STATUS_LABEL[row.status]}</p>
            <p className="text-base text-muted">Compró {row.bought_by} el {dayLabel(row.bought_at)}</p>
          </li>
        ))}
      </ul>
    </>
  )
}

function Past({ fail }: { fail: Fail }) {
  const [month, setMonth] = useState(() => dayOf(new Date()).slice(0, 7))
  const load = useCallback(() => client.api<History>(`/reports/history?month=${month}`), [month])
  const { data, error } = useLoad(load, fail)
  // The answer for the previous month may still be on screen while the new one loads.
  const history = data?.month === month ? data : null

  return (
    <>
      <Title>Historial</Title>
      <MonthPicker month={month} onChange={setMonth} />
      <Notice>{error}</Notice>
      {!history && !error && <p>Cargando…</p>}
      {history?.data.length === 0 && <p className="rounded-2xl bg-raised p-4">No hubo compras este mes</p>}
      {!!history?.data.length && <Purchases rows={history.data} />}
    </>
  )
}

export default function Page() {
  return <Shell roles={ROLES}>{(_, fail) => <Past fail={fail} />}</Shell>
}
