'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { client } from '@/lib/web/browser'
import { PinField } from '../_components/pin-field'
import { Button, Notice, Welcome } from '../_components/ui'

export default function Login() {
  const router = useRouter()
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [isSending, setSending] = useState(false)

  useEffect(() => {
    if (!client.hasDevice()) router.replace('/activar')
  }, [router])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSending(true)
    try {
      await client.login(pin)
      router.replace('/')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Algo falló.')
      setPin('')
      setSending(false)
    }
  }

  return (
    <Welcome title="Entrar">
    <form onSubmit={submit} className="space-y-4">
      <PinField label="Tu PIN" value={pin} onChange={setPin} />
      <Notice>{error}</Notice>
      <Button type="submit" className="w-full" disabled={isSending}>{isSending ? 'Entrando…' : 'Entrar'}</Button>
      <Link href="/activar" className="block py-3 text-center text-soft underline">Tengo un código nuevo</Link>
    </form>
    </Welcome>
  )
}
