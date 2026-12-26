'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { client } from '@/lib/web/browser'
import { ApiError, type Member, type Role } from '@/lib/web/client'
import { Menu } from './menu'

export type Fail = (error: unknown) => string
type ShellProps = { roles: Role[]; children: (member: Member, fail: Fail) => ReactNode }

// Sends each person to a screen their role can use. The API enforces the permissions.
export function Shell({ roles, children }: ShellProps) {
  const router = useRouter()
  const [member, setMember] = useState<Member | null>(null)

  useEffect(() => {
    const current = client.member()
    if (!client.hasSession() || !current) return router.replace('/entrar')
    if (!roles.includes(current.role)) return router.replace(current.role === 'colaborador' ? '/agregar' : '/lista')
    setMember(current)
  }, [router, roles])

  const fail: Fail = (error) => {
    if (!(error instanceof ApiError)) return 'Algo falló. Inténtalo de nuevo.'
    if (error.code === 'no_autenticado') router.replace('/entrar')
    return error.message
  }

  if (!member) return <p>Cargando…</p>
  return (
    <>
      <Menu member={member} />
      <main className="space-y-4">{children(member, fail)}</main>
    </>
  )
}
