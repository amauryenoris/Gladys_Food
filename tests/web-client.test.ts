import { describe, expect, test, vi } from 'vitest'
import { ApiError, createClient, type Store } from '@/lib/web/client'

const memoryStore = (initial: Record<string, string> = {}): Store => {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  }
}
const reply = (status: number, body: unknown) => Response.json(body, { status })
const tokens = (name: string) => ({ access_token: name, refresh_token: `r-${name}`, expires_at: 1 })
const signedIn = () => memoryStore({ device: 'phone', session: JSON.stringify(tokens('old')) })
const expired = () => reply(401, { error: { code: 'no_autenticado', message: 'Tienes que entrar de nuevo.' } })

describe('web client', () => {
  test('renews an expired session once, even for simultaneous requests', async () => {
    const request = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/auth/refresh')) return reply(200, tokens('new'))
      return new Headers(init?.headers).get('authorization') === 'Bearer new' ? reply(200, { ok: true }) : expired()
    })
    const client = createClient(signedIn(), request as typeof fetch)

    const results = await Promise.all([client.api('/items'), client.api('/products')])

    expect(results).toEqual([{ ok: true }, { ok: true }])
    expect(request.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1)
  })

  test('forgets the session but keeps the phone when it cannot be renewed', async () => {
    const store = signedIn()
    const client = createClient(store, (async () => expired()) as typeof fetch)

    await expect(client.api('/items')).rejects.toMatchObject({ code: 'no_autenticado' })
    expect([store.getItem('session'), store.getItem('device')]).toEqual([null, 'phone'])
  })

  test('keeps the session when there is no connection', async () => {
    const store = signedIn()
    const client = createClient(store, (async () => { throw new TypeError('offline') }) as typeof fetch)

    await expect(client.api('/items')).rejects.toMatchObject({ code: 'sin_conexion' })
    expect(store.getItem('session')).not.toBeNull()
  })

  test('activating remembers the phone, and logging in reuses it', async () => {
    const store = memoryStore()
    const bodies: unknown[] = []
    const member = { id: '1', display_name: 'Mamá', role: 'gestor' }
    const client = createClient(store, (async (_url: string, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)))
      return reply(200, { ...tokens('a'), member, device_credential: 'phone' })
    }) as typeof fetch)

    await client.activate('CODE', '482915')
    await client.login('482915')

    expect(bodies).toEqual([{ code: 'CODE', pin: '482915' }, { device_credential: 'phone', pin: '482915' }])
    expect([client.member(), client.hasDevice(), client.hasSession()]).toEqual([member, true, true])
  })

  test('shows the message sent by the API', async () => {
    const client = createClient(memoryStore(), (async () => reply(422, { error: { code: 'pin_obvio', message: 'Fácil.' } })) as typeof fetch)

    await expect(client.activate('CODE', '123456')).rejects.toEqual(new ApiError('pin_obvio', 'Fácil.'))
  })
})
