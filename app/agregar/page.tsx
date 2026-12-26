'use client'

import { useCallback, useEffect, useState } from 'react'
import type { Member, Role } from '@/lib/web/client'
import { fetchAll, STATUS_LABEL, type Item, type Product } from '@/lib/web/items'
import { Shell, type Fail } from '../_components/shell'
import { Notice, Title } from '../_components/ui'
import { AddForm } from './add-form'

const ROLES: Role[] = ['admin', 'gestor', 'colaborador']

function Listed({ items }: { items: Item[] }) {
  if (!items.length) return null
  return (
    <section>
      <h2 className="mt-8 mb-3 font-title text-2xl font-semibold">Ya en la lista</h2>
      <ul className="sheet">
        {items.map((item) => (
          <li key={item.id} className="flex justify-between gap-3">
            <span>
              {item.name} · {item.quantity} {item.unit}
              {item.urgent && <span className="block text-base text-alert">Urgente</span>}
            </span>
            <span className="shrink-0 text-soft">{STATUS_LABEL[item.status]}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Add({ member, fail }: { member: Member; fail: Fail }) {
  const [products, setProducts] = useState<Product[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [error, setError] = useState('')

  const loadItems = useCallback(() => {
    fetchAll<Item>('/items').then(setItems).catch((failure) => setError(fail(failure)))
  }, [])

  useEffect(() => {
    loadItems()
    fetchAll<Product>('/products')
      .then((rows) => setProducts(rows.filter((product) => product.active !== false)))
      .catch((failure) => setError(fail(failure)))
  }, [loadItems])

  return (
    <>
      <Title>{member.role === 'colaborador' ? '¿Qué hace falta?' : 'Agregar'}</Title>
      <Notice>{error}</Notice>
      <AddForm products={products} fail={fail} onAdded={loadItems} />
      <Listed items={items} />
    </>
  )
}

export default function Page() {
  return <Shell roles={ROLES}>{(member, fail) => <Add member={member} fail={fail} />}</Shell>
}
