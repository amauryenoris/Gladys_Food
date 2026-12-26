import { afterEach, describe, expect, test, vi } from 'vitest'
import { POST as login } from '@/app/api/v1/auth/login/route'

const send = (body: string) => login(new Request('http://test.local', { method: 'POST', body }), undefined as never)
const validBody = JSON.stringify({ device_credential: 'x'.repeat(43), pin: '482915' })

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('API errors', () => {
  test('wrong input is the caller fault', async () => {
    const response = await send(JSON.stringify({ pin: '1' }))

    expect(response.status).toBe(400)
  })

  test('a missing server variable is a server error, not invalid input', async () => {
    vi.stubEnv('SUPABASE_SECRET_KEY', '')
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const response = await send(validBody)

    expect(response.status).toBe(500)
    expect((await response.json()).error.code).toBe('error_interno')
  })
})
