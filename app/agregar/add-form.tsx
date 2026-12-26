'use client'

import { useRef, useState, type FormEvent } from 'react'
import { client } from '@/lib/web/browser'
import type { Product } from '@/lib/web/items'
import type { Fail } from '../_components/shell'
import { Button, Field, Notice } from '../_components/ui'

// The button follows the screen only once there is something to add.
const FLOATING = 'sticky bottom-4 shadow-[0_8px_24px_rgb(0_0_0/0.16)]'
const EMPTY = { name: '', quantity: '1', unit: 'libra', note: '', urgent: false, product_id: null as string | null }

type Draft = typeof EMPTY

// The same key is sent again until the server confirms, so a retry never duplicates.
function useSubmit(fail: Fail, onAdded: () => void) {
  const key = useRef<string | null>(null)
  const [result, setResult] = useState({ error: '', success: '' })
  const [isSending, setSending] = useState(false)

  async function submit(draft: Draft) {
    key.current ??= crypto.randomUUID()
    setSending(true)
    setResult({ error: '', success: '' })
    try {
      const body = JSON.stringify({ ...draft, quantity: Number(draft.quantity), note: draft.note || null })
      const added = await client.api<{ already_listed: boolean }>('/items', {
        method: 'POST', headers: { 'idempotency-key': key.current }, body,
      })
      key.current = null
      setResult({ error: '', success: `Agregado: ${draft.name}.${added.already_listed ? ' Ojo: ya estaba en la lista.' : ''}` })
      onAdded()
      return true
    } catch (failure) {
      setResult({ error: fail(failure), success: '' })
      return false
    } finally {
      setSending(false)
    }
  }

  return { submit, result, isSending, forgetKey: () => void (key.current = null) }
}

function QuickButtons({ products, selected, onPick }: { products: Product[]; selected: string | null; onPick: (product: Product) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {products.map((product) => (
        <Button key={product.id} className="!px-2 text-base leading-tight" aria-pressed={selected === product.id} look={selected === product.id ? 'primary' : 'plain'} onClick={() => onPick(product)}>
          {product.name}
        </Button>
      ))}
    </div>
  )
}

export function AddForm({ products, fail, onAdded }: { products: Product[]; fail: Fail; onAdded: () => void }) {
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const { submit, result, isSending, forgetKey } = useSubmit(fail, onAdded)
  const change = (changes: Partial<Draft>) => {
    forgetKey()
    setDraft((current) => ({ ...current, ...changes }))
  }

  async function send(event: FormEvent) {
    event.preventDefault()
    if (await submit(draft)) setDraft(EMPTY)
  }

  return (
    <form onSubmit={send} className="space-y-4">
      <QuickButtons
        products={products}
        selected={draft.product_id}
        onPick={(product) => change({ name: product.name, unit: product.unit, quantity: String(product.default_quantity), product_id: product.id })}
      />
      <Field label="Producto" required maxLength={80} value={draft.name} onChange={(event) => change({ name: event.target.value, product_id: null })} />
      <div className="grid grid-cols-2 gap-2">
        <Field label="Cantidad" type="number" inputMode="decimal" min="0.01" step="0.01" required value={draft.quantity} onChange={(event) => change({ quantity: event.target.value })} />
        <Field label="Unidad" required maxLength={20} value={draft.unit} onChange={(event) => change({ unit: event.target.value })} />
      </div>
      <label className="flex min-h-12 items-center gap-3">
        <input type="checkbox" className="size-6 accent-alert" checked={draft.urgent} onChange={(event) => change({ urgent: event.target.checked })} />
        Es urgente
      </label>
      <Field label="Nota (si quieres)" maxLength={500} value={draft.note} onChange={(event) => change({ note: event.target.value })} />
      <Notice>{result.error}</Notice>
      <Notice tone="success">{result.success}</Notice>
      <Button type="submit" className={`min-h-14 w-full text-xl ${draft.name ? FLOATING : ''}`} disabled={isSending}>
        {isSending ? 'Enviando…' : draft.name ? `Agregar ${draft.name}` : 'Agregar'}
      </Button>
    </form>
  )
}
