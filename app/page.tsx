import { readSupabaseConfig } from '@/lib/env'
import { Checks } from './checks'

export const dynamic = 'force-dynamic'

export default function Page() {
  return (
    <main>
      <h1>Prueba de conexión</h1>
      <p>✅ La página abrió.</p>
      <noscript>Este teléfono no está ejecutando la prueba. Envía una captura.</noscript>
      <Checks config={readSupabaseConfig()} />
    </main>
  )
}
