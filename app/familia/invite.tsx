import { inviteMessage } from '@/lib/web/format'
import { Button } from '../_components/ui'

export type Invitation = { name: string; code: string }

export function Invite({ invitation, onClose }: { invitation: Invitation; onClose: () => void }) {
  const message = inviteMessage(invitation.name, invitation.code, window.location.origin)

  return (
    <section className="space-y-3 rounded-2xl bg-leaf-pale p-4">
      <p>Código de {invitation.name}. Solo se muestra ahora.</p>
      <p className="select-all text-center text-2xl font-semibold tabular-nums">{invitation.code}</p>
      <a className="flex min-h-12 items-center justify-center rounded-xl bg-leaf font-semibold text-white" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
        Enviar por WhatsApp
      </a>
      <Button look="quiet" className="w-full" onClick={onClose}>Ya lo envié</Button>
    </section>
  )
}
