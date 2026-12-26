'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { client } from '@/lib/web/browser'
import { PinField } from '../_components/pin-field'
import { Button, Field, Notice, Welcome } from '../_components/ui'

export default function Activate() {
  const router = useRouter()
  const [code, setCode] = useState('')
  const [pin, setPin] = useState('')
  const [repeated, setRepeated] = useState('')
  const [error, setError] = useState('')
  const [isSending, setSending] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pin !== repeated) return setError('Los dos PIN no son iguales.')
    setSending(true)
    try {
      await client.activate(code.trim(), pin)
      router.replace('/')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Algo falló.')
      setSending(false)
    }
  }

  return (
    <Welcome title="Activar este teléfono">
    <form onSubmit={submit} className="space-y-4">
      <p className="text-soft">Escribe el código que te mandaron y elige un PIN de 6 números.</p>
      <Field label="Código" required autoCapitalize="characters" autoComplete="off" value={code} onChange={(event) => setCode(event.target.value)} />
      <PinField label="Elige tu PIN" value={pin} onChange={setPin} />
      <PinField label="Repite el PIN" value={repeated} onChange={setRepeated} />
      <Notice>{error}</Notice>
      <Button type="submit" className="w-full" disabled={isSending}>{isSending ? 'Activando…' : 'Activar'}</Button>
    </form>
    </Welcome>
  )
}
