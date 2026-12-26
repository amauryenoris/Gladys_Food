import { describe, expect, test, vi } from 'vitest'
import { checkSupabase } from '../lib/health'

const config = { url: 'https://demo.supabase.co', key: 'sb_publishable_demo' }

describe('checkSupabase', () => {
  test('returns ok when the Auth health endpoint answers 200', async () => {
    const request = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }))

    const result = await checkSupabase(config, request)

    expect(result.isOk).toBe(true)
    expect(request).toHaveBeenCalledWith(
      'https://demo.supabase.co/auth/v1/health',
      expect.objectContaining({ headers: { apikey: config.key } }),
    )
  })

  test('returns the HTTP status when Supabase rejects the request', async () => {
    const request = vi.fn().mockResolvedValue(new Response('', { status: 403 }))

    const result = await checkSupabase(config, request)

    expect(result).toMatchObject({ isOk: false, detail: 'HTTP 403' })
  })

  test('returns a failure instead of throwing when there is no connection', async () => {
    const request = vi.fn().mockRejectedValue(new TypeError('fetch failed'))

    const result = await checkSupabase(config, request)

    expect(result).toMatchObject({ isOk: false, detail: 'Sin respuesta' })
  })
})
