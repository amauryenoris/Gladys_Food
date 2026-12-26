'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { client } from '@/lib/web/browser'
import type { Member, Role } from '@/lib/web/client'

const PAGES: { href: string; label: string; roles: Role[] }[] = [
  { href: '/lista', label: 'Lista', roles: ['admin', 'gestor', 'miembro'] },
  { href: '/agregar', label: 'Agregar', roles: ['admin', 'gestor', 'colaborador'] },
  { href: '/historial', label: 'Historial', roles: ['admin', 'gestor', 'miembro'] },
  { href: '/familia', label: 'Familia', roles: ['admin'] },
]
const ROW = 'flex min-h-12 w-full items-center rounded-lg px-4 text-left'

// Closes the menu with Escape or a touch outside of it.
function useDismiss(isOpen: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!isOpen) return
    const onPointer = (event: PointerEvent) => !ref.current?.contains(event.target as Node) && close()
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close()
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [isOpen, close])
  return ref
}

const Icon = ({ isOpen }: { isOpen: boolean }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d={isOpen ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} />
  </svg>
)

function Items({ member, close }: { member: Member; close: () => void }) {
  const path = usePathname()
  const router = useRouter()
  const logout = () => void client.logout().then(() => router.replace('/entrar'))

  return (
    <nav className="drop absolute right-0 top-full mt-2 w-60 rounded-2xl border border-line bg-sheet p-2 shadow-[0_8px_24px_rgb(0_0_0/0.12)]">
      {PAGES.filter((page) => page.roles.includes(member.role)).map((page) => (
        <Link key={page.href} href={page.href} onClick={close} aria-current={path === page.href ? 'page' : undefined}
          className={`${ROW} ${path === page.href ? 'bg-raised font-semibold' : ''}`}>
          {page.label}
        </Link>
      ))}
      <button type="button" onClick={logout} className={`${ROW} mt-2 !rounded-t-none border-t border-line text-soft`}>Cerrar sesión</button>
    </nav>
  )
}

export function Menu({ member }: { member: Member }) {
  const [isOpen, setOpen] = useState(false)
  const [close] = useState(() => () => setOpen(false))
  const ref = useDismiss(isOpen, close)

  return (
    <div className="sticky top-0 z-10 -mx-4 flex items-center justify-between border-b border-line bg-paper px-4 py-2">
      <p className="text-soft">{member.display_name}</p>
      <div ref={ref} className="relative">
        <button type="button" aria-expanded={isOpen} onClick={() => setOpen(!isOpen)}
          className="flex min-h-12 items-center gap-2 rounded-xl border border-edge bg-sheet px-4 font-semibold">
          <Icon isOpen={isOpen} />
          Menú
        </button>
        {isOpen && <Items member={member} close={close} />}
      </div>
    </div>
  )
}
