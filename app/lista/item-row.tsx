import type { Member } from '@/lib/web/client'
import { STATUS_LABEL, type Item } from '@/lib/web/items'
import { useState } from 'react'
import { Button } from '../_components/ui'
import { EditItem, type ItemChanges } from './edit-item'

export type ItemAction = 'claim' | 'buy' | 'release' | 'deliver' | 'delete'
type Props = {
  item: Item; member: Member; isBusy: boolean
  onAction: (action: ItemAction) => void
  onSave: (changes: ItemChanges) => Promise<boolean>
}

function Details({ item }: { item: Item }) {
  const claimedBy = item.status !== 'falta' && item.claimed_by_name
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-xl font-semibold">{item.name}</p>
        <p className="shrink-0 tabular-nums text-soft">{item.quantity} {item.unit}</p>
      </div>
      {item.urgent && <p className="font-semibold text-alert">Urgente</p>}
      {item.note && <p className="text-soft">“{item.note}”</p>}
      {item.status !== 'falta' && (
        <p className="font-semibold text-leaf">{STATUS_LABEL[item.status]}{claimedBy ? ` · ${claimedBy}` : ''}</p>
      )}
      <p className="text-base text-muted">Agregó {item.created_by_name}</p>
    </>
  )
}

export function ItemRow({ item, member, isBusy, onAction, onSave }: Props) {
  const [isEditing, setEditing] = useState(false)
  const isManager = member.role === 'admin' || member.role === 'gestor'
  const isMine = item.claimed_by === member.id
  const canBuy = item.status === 'falta' || (item.status === 'reservado' && isMine)
  const canUndo = (item.status === 'reservado' || item.status === 'comprado') && (isManager || isMine)
  const run = (action: ItemAction) => ({ disabled: isBusy, onClick: () => onAction(action) })

  if (isEditing) {
    return (
      <li>
        <EditItem item={item} isBusy={isBusy} onCancel={() => setEditing(false)}
          onSave={async (changes) => setEditing(!(await onSave(changes)))} />
      </li>
    )
  }

  return (
    <li>
      <Details item={item} />
      <div className="mt-2 flex gap-2 empty:hidden">
        {item.status === 'falta' && <Button look="soft" className="flex-1" {...run('claim')}>Reservar</Button>}
        {canBuy && <Button className="flex-1" {...run('buy')}>Ya lo compré</Button>}
        {item.status === 'comprado' && isManager && <Button className="flex-1" {...run('deliver')}>Ya llegó</Button>}
      </div>
      <div className="flex justify-end empty:hidden">
        {canUndo && <Button look="quiet" {...run('release')}>{item.status === 'comprado' ? 'No se compró' : 'Soltar'}</Button>}
        {isManager && <Button look="quiet" onClick={() => setEditing(true)}>Editar</Button>}
        {item.status === 'falta' && isManager && <Button look="quiet" {...run('delete')}>Borrar</Button>}
      </div>
    </li>
  )
}
