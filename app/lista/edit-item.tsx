import { useState, type FormEvent } from 'react'
import type { Item } from '@/lib/web/items'
import { Button, Field } from '../_components/ui'

export type ItemChanges = { name: string; quantity: number; unit: string; urgent: boolean; note: string | null }
type Props = { item: Item; isBusy: boolean; onCancel: () => void; onSave: (changes: ItemChanges) => void }

export function EditItem({ item, isBusy, onCancel, onSave }: Props) {
  const [draft, setDraft] = useState({ name: item.name, quantity: String(item.quantity), unit: item.unit, urgent: item.urgent, note: item.note ?? '' })
  const change = (changes: Partial<typeof draft>) => setDraft((current) => ({ ...current, ...changes }))

  function submit(event: FormEvent) {
    event.preventDefault()
    onSave({ ...draft, quantity: Number(draft.quantity), note: draft.note || null })
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Producto" required maxLength={80} value={draft.name} onChange={(event) => change({ name: event.target.value })} />
      <div className="grid grid-cols-2 gap-2">
        <Field label="Cantidad" type="number" inputMode="decimal" min="0.01" step="0.01" required value={draft.quantity} onChange={(event) => change({ quantity: event.target.value })} />
        <Field label="Unidad" required maxLength={20} value={draft.unit} onChange={(event) => change({ unit: event.target.value })} />
      </div>
      <label className="flex min-h-12 items-center gap-3">
        <input type="checkbox" className="size-6 accent-alert" checked={draft.urgent} onChange={(event) => change({ urgent: event.target.checked })} />
        Es urgente
      </label>
      <Field label="Nota" maxLength={500} value={draft.note} onChange={(event) => change({ note: event.target.value })} />
      <div className="flex gap-2">
        <Button type="submit" className="grow" disabled={isBusy}>Guardar</Button>
        <Button look="plain" onClick={onCancel}>No cambiar</Button>
      </div>
    </form>
  )
}
