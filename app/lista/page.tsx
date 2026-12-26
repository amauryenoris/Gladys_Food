'use client'

import { useCallback, useEffect, useState } from 'react'
import { client } from '@/lib/web/browser'
import type { Member, Role } from '@/lib/web/client'
import { fetchAll, type Item } from '@/lib/web/items'
import { Shell, type Fail } from '../_components/shell'
import { Button, Notice, Title } from '../_components/ui'
import { ItemRow, type ItemAction } from './item-row'

const ROLES: Role[] = ['admin', 'gestor', 'miembro']

function summary(items: Item[]) {
  const urgent = items.filter((item) => item.urgent).length
  const total = items.length === 1 ? '1 cosa' : `${items.length} cosas`
  return urgent ? `${total} · ${urgent} urgente${urgent > 1 ? 's' : ''}` : total
}

function List({ member, fail }: { member: Member; fail: Fail }) {
  const [items, setItems] = useState<Item[] | null>(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')

  const load = useCallback(async () => {
    try {
      setItems(await fetchAll<Item>('/items'))
    } catch (failure) {
      setError(fail(failure))
    }
  }, [])

  useEffect(() => void load(), [load])

  async function change(item: Item, path: string, init: RequestInit) {
    setBusyId(item.id)
    setError('')
    let isDone = true
    try {
      await client.api(`/items/${item.id}${path}`, init)
    } catch (failure) {
      setError(fail(failure))
      isDone = false
    }
    await load()
    setBusyId('')
    return isDone
  }

  function act(item: Item, action: ItemAction) {
    if (action === 'release' && item.status === 'comprado' && !window.confirm(`¿${item.name} vuelve a la lista?`)) return
    if (action !== 'delete') return void change(item, `/${action}`, { method: 'POST' })
    if (window.confirm(`¿Borrar ${item.name}?`)) void change(item, '', { method: 'DELETE' })
  }

  return (
    <>
      <Title detail={items?.length ? summary(items) : undefined}>Lo que falta</Title>
      <Notice>{error}</Notice>
      {!items && !error && <p>Cargando la lista…</p>}
      {!items && error && <Button onClick={() => { setError(''); void load() }}>Probar otra vez</Button>}
      {items?.length === 0 && <p className="rounded-2xl bg-leaf-pale p-4">No falta nada por ahora</p>}
      {!!items?.length && (
        <ul className="sheet">
          {items.map((item) => (
            <ItemRow key={item.id} item={item} member={member} isBusy={busyId === item.id} onAction={(action) => act(item, action)}
              onSave={(changes) => change(item, '', { method: 'PATCH', body: JSON.stringify(changes) })} />
          ))}
        </ul>
      )}
    </>
  )
}

export default function Page() {
  return <Shell roles={ROLES}>{(member, fail) => <List member={member} fail={fail} />}</Shell>
}
