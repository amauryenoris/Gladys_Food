import { useState } from 'react'
import type { Member, Role } from '@/lib/web/client'
import { Button, Field, Select } from '../_components/ui'

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administrador', gestor: 'Gestor (mamá)', miembro: 'Familiar (tíos)', colaborador: 'Colaborador (en Cuba)',
}

type Props = {
  member: Member; isSelf: boolean; isBusy: boolean
  onSave: (changes: { display_name: string; role: Role }) => Promise<boolean>
  onReset: () => void; onRemove: () => void
}

export function MemberRow({ member, isSelf, isBusy, onSave, onReset, onRemove }: Props) {
  const [draft, setDraft] = useState<{ display_name: string; role: Role } | null>(null)

  if (draft) {
    return (
      <li className="space-y-3">
        <Field label="Nombre" maxLength={60} value={draft.display_name} onChange={(event) => setDraft({ ...draft, display_name: event.target.value })} />
        <Select label="Papel" options={ROLE_LABEL} value={draft.role} onChange={(event) => setDraft({ ...draft, role: event.target.value as Role })} />
        <div className="flex gap-2">
          <Button className="grow" disabled={isBusy || !draft.display_name.trim()} onClick={async () => (await onSave(draft)) && setDraft(null)}>Guardar</Button>
          <Button look="plain" onClick={() => setDraft(null)}>No cambiar</Button>
        </div>
      </li>
    )
  }

  return (
    <li>
      <p className="text-xl font-semibold">{member.display_name}{isSelf && ' (tú)'}</p>
      <p className="text-soft">{ROLE_LABEL[member.role]}</p>
      <div className="flex flex-wrap gap-2">
        <Button look="quiet" onClick={() => setDraft({ display_name: member.display_name, role: member.role })}>Editar</Button>
        {!isSelf && <Button look="quiet" disabled={isBusy} onClick={onReset}>Código nuevo</Button>}
        {!isSelf && <Button look="quiet" disabled={isBusy} onClick={onRemove}>Quitar</Button>}
      </div>
    </li>
  )
}
