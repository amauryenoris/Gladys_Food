'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { client } from '@/lib/web/browser'

export default function Start() {
  const router = useRouter()

  useEffect(() => {
    if (!client.hasDevice()) return router.replace('/activar')
    if (!client.hasSession()) return router.replace('/entrar')
    router.replace(client.member()?.role === 'colaborador' ? '/agregar' : '/lista')
  }, [router])

  return <p>Cargando…</p>
}
