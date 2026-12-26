import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { POST as activate } from '@/app/api/v1/auth/activate/route'
import { adminClient } from '@/lib/server/pin/admin'
import { bootstrapFamily } from '@/lib/server/pin/members'

export const PIN = '482915'
const families: string[] = []
const users = new Set<string>()

type Handler = (request: Request, context: never) => Promise<Response>
type Options = {
  body?: unknown; token?: string; ip?: string; params?: Record<string, string>
  method?: string; query?: string; headers?: Record<string, string>
}

export async function call(handler: Handler, options: Options = {}) {
  const headers = new Headers({ 'x-forwarded-for': options.ip ?? randomUUID(), ...options.headers })
  if (options.token) headers.set('authorization', `Bearer ${options.token}`)
  const request = new Request(`http://test.local/${options.query ?? ''}`, {
    method: options.method ?? 'POST',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  const response = await handler(request, { params: Promise.resolve(options.params ?? {}) } as never)
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}

export function directClient(token?: string) {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: token ? { headers: { Authorization: `Bearer ${token}` } } : {},
  })
}

export async function createFamily() {
  const created = await bootstrapFamily(`Prueba ${randomUUID().slice(0, 8)}`, 'Admin')
  const { data } = await adminClient().from('members').select('family_id').eq('id', created.memberId).single()
  families.push(data!.family_id)
  return { ...created, familyId: data!.family_id as string }
}

export async function activateCode(code: string, pin = PIN) {
  const response = await call(activate, { body: { code, pin } })
  if (response.status !== 200) throw new Error(JSON.stringify(response.body))
  return response.body as { device_credential: string; access_token: string; refresh_token: string; member: { id: string } }
}

export async function cleanUp() {
  const admin = adminClient()
  for (const familyId of families.splice(0)) {
    const { data } = await admin.from('members').select('user_id').eq('family_id', familyId)
    data?.forEach((member) => member.user_id && users.add(member.user_id))
    await admin.from('families').delete().eq('id', familyId)
  }
  for (const userId of users) await admin.auth.admin.deleteUser(userId)
  users.clear()
}
