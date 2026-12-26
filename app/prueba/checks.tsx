'use client'

import { useCallback, useEffect, useState } from 'react'
import { checkSupabase, timedCheck, type CheckResult, type SupabaseConfig } from '@/lib/health'

type Results = { api: CheckResult; server: CheckResult; direct: CheckResult; date: string }

async function runChecks(config: SupabaseConfig): Promise<Results> {
  let server: CheckResult = { isOk: false, detail: 'No se pudo preguntar', ms: 0 }
  const api = await timedCheck(async (signal) => {
    const response = await fetch('/api/ping', { cache: 'no-store', signal })
    if (response.ok) server = (await response.clone().json()).supabase
    return response
  })
  const direct = await checkSupabase(config)
  return { api, server, direct, date: new Date().toLocaleString('es') }
}

function Row({ label, result }: { label: string; result: CheckResult }) {
  return (
    <p>
      {result.isOk ? '✅' : '❌'} <strong>{label}</strong>
      <br />
      {result.isOk ? 'Funciona' : 'Falló'} ({result.detail}, {result.ms} ms)
    </p>
  )
}

export function Checks({ config }: { config: SupabaseConfig }) {
  const [results, setResults] = useState<Results | null>(null)

  const run = useCallback(() => {
    setResults(null)
    void runChecks(config).then(setResults)
  }, [config.url, config.key])

  useEffect(run, [run])

  if (!results) return <p>⏳ Probando, espera un momento…</p>

  return (
    <>
      <Row label="Nuestra aplicación" result={results.api} />
      <Row label="La aplicación llega a la base de datos" result={results.server} />
      <Row label="El teléfono llega a la base de datos (opcional)" result={results.direct} />
      <p>{results.date}</p>
      <button type="button" onClick={run} style={{ fontSize: 22, padding: '12px 24px' }}>
        Probar otra vez
      </button>
      <p>Envía una captura de esta pantalla y di si usaste datos o wifi.</p>
    </>
  )
}
