const TIMEOUT_MS = 15_000

export type SupabaseConfig = { url: string; key: string }
export type CheckResult = { isOk: boolean; detail: string; ms: number }

export async function timedCheck(run: (signal: AbortSignal) => Promise<Response>): Promise<CheckResult> {
  const start = Date.now()
  try {
    const response = await run(AbortSignal.timeout(TIMEOUT_MS))
    return { isOk: response.ok, detail: `HTTP ${response.status}`, ms: Date.now() - start }
  } catch {
    return { isOk: false, detail: 'Sin respuesta', ms: Date.now() - start }
  }
}

export function checkSupabase(config: SupabaseConfig, request: typeof fetch = fetch) {
  return timedCheck((signal) =>
    request(`${config.url}/auth/v1/health`, {
      headers: { apikey: config.key },
      cache: 'no-store',
      signal,
    }),
  )
}
