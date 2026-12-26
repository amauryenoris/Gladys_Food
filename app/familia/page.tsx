'use client'

import { useState, type FormEvent } from 'react'
import { client } from '@/lib/web/browser'
import type { Member, Role } from '@/lib/web/client'
import { fetchAll } from '@/lib/web/items'
import { Shell, type Fail } from '../_components/shell'
import { Button, Field, Notice, Select, Title } from '../_components/ui'
import { useLoad } from '../_components/use-load'
import { Invite, type Invitation } from './invite'
import { MemberRow, ROLE_LABEL } from './member-row'

const ROLES: Role[] = ['admin']
const load = () => fetchAll<Member>('/members')
const send = <Result,>(path: string, method: string, body?: object) =>
  client.api<Result>(path, { method, body: body && JSON.stringify(body) })

function NewMember({ isBusy, onCreate }: { isBusy: boolean; onCreate: (name: string, role: Role) => Promise<boolean> }) {
  const [name, setName] = useState('')
  const [role, setRole] = useState<Role>('miembro')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (await onCreate(name.trim(), role)) setName('')
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <h2 className="mt-8 font-title text-2xl font-semibold">Agregar un familiar</h2>
      <Field label="Nombre" required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} />
      <Select label="Papel" options={ROLE_LABEL} value={role} onChange={(event) => setRole(event.target.value as Role)} />
      <Button type="submit" className="w-full" disabled={isBusy}>Crear y ver su código</Button>
    </form>
  )
}

function Family({ me, fail }: { me: Member; fail: Fail }) {
  const { data, error, isBusy, run } = useLoad(load, fail)
  const [invitation, setInvitation] = useState<Invitation | null>(null)

  const invite = (name: string, path: string, body?: object) =>
    run(async () => {
      const { activation_code } = await send<{ activation_code: string }>(path, 'POST', body)
      setInvitation({ name, code: activation_code })
      window.scrollTo(0, 0)
    })

  const reset = (member: Member) =>
    window.confirm(`¿Dar un código nuevo a ${member.display_name}? Su PIN actual deja de servir.`) &&
    void invite(member.display_name, `/members/${member.id}/reset`)
  const remove = (member: Member) =>
    window.confirm(`¿Quitar a ${member.display_name}?`) && void run(() => send(`/members/${member.id}`, 'DELETE'))

  return (
    <>
      <Title>Familia</Title>
      {invitation && <Invite invitation={invitation} onClose={() => setInvitation(null)} />}
      <Notice>{error}</Notice>
      {!data && !error && <p>Cargando…</p>}
      {data && (
        <ul className="sheet">
          {data.map((member) => (
            <MemberRow key={member.id} member={member} isSelf={member.id === me.id} isBusy={isBusy}
              onSave={(changes) => run(() => send(`/members/${member.id}`, 'PATCH', changes))}
              onReset={() => reset(member)} onRemove={() => remove(member)} />
          ))}
        </ul>
      )}
      <NewMember isBusy={isBusy} onCreate={(name, role) => invite(name, '/members', { display_name: name, role })} />
    </>
  )
}

export default function Page() {
  return <Shell roles={ROLES}>{(member, fail) => <Family me={member} fail={fail} />}</Shell>
}
