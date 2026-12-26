import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { POST as activate } from '@/app/api/v1/auth/activate/route'
import { POST as login } from '@/app/api/v1/auth/login/route'
import { POST as logout } from '@/app/api/v1/auth/logout/route'
import { POST as refresh } from '@/app/api/v1/auth/refresh/route'
import { GET as me } from '@/app/api/v1/me/route'
import { POST as createMember } from '@/app/api/v1/members/route'
import { POST as reset } from '@/app/api/v1/members/[id]/reset/route'
import { GET as openapi } from '@/app/api/v1/openapi.json/route'
import { adminClient } from '@/lib/server/pin/admin'
import { createActivationCode, hashSecret, normalizeCode } from '@/lib/server/pin/codes'
import { runSql } from '../scripts/management.mjs'
import { activateCode, call, cleanUp, createFamily, PIN } from './helpers'

let family: Awaited<ReturnType<typeof createFamily>>
let admin: Awaited<ReturnType<typeof activateCode>>

beforeAll(async () => {
  family = await createFamily()
  admin = await activateCode(family.activationCode)
})
afterAll(cleanUp)

async function addMember(role: string) {
  const response = await call(createMember, { token: admin.access_token, body: { display_name: role, role } })
  expect(response.status).toBe(201)
  return response.body as { member: { id: string }; activation_code: string }
}

const signIn = (device: string, pin = PIN) => call(login, { body: { device_credential: device, pin } })

describe('activation and login', () => {
  test('a activated device signs in with its PIN and can read /me', async () => {
    const session = await signIn(admin.device_credential)
    const profile = await call(me, { token: session.body.access_token })

    expect(session.status).toBe(200)
    expect(profile.body.member.role).toBe('admin')
    expect(profile.body.family.id).toBe(family.familyId)
  })

  test('a used code does not work again', async () => {
    const response = await call(activate, { body: { code: family.activationCode, pin: PIN } })

    expect(response.status).toBe(401)
    expect(response.body.error.code).toBe('credenciales_invalidas')
  })

  test('an expired code does not work', async () => {
    const code = createActivationCode()
    const { data } = await adminClient().from('members').select('user_id').eq('id', admin.member.id).single()
    const user = await adminClient().auth.admin.createUser({ email: `${randomUUID()}@members.gladys.invalid`, email_confirm: true })
    await adminClient().rpc('create_member', {
      p_actor_user_id: data!.user_id, p_user_id: user.data.user!.id, p_name: 'Tarde', p_role: 'miembro',
      p_code_hash: hashSecret(normalizeCode(code)), p_expires_at: new Date(Date.now() - 3_600_000).toISOString(),
    })

    const response = await call(activate, { body: { code, pin: PIN } })

    expect(response.status).toBe(401)
  })

  test('an obvious PIN is rejected without consuming the code', async () => {
    const { activation_code } = await addMember('miembro')

    const rejected = await call(activate, { body: { code: activation_code, pin: '123456' } })
    const accepted = await call(activate, { body: { code: activation_code, pin: PIN } })

    expect(rejected.body.error.code).toBe('pin_obvio')
    expect(accepted.status).toBe(200)
  })

  test('the correct PIN fails on a device that was never activated', async () => {
    const response = await signIn('x'.repeat(43))

    expect(response.status).toBe(401)
    expect(response.body.error.code).toBe('credenciales_invalidas')
  })

  test('limits activation attempts per IP', async () => {
    const ip = randomUUID()
    const attempt = () => call(activate, { ip, body: { code: createActivationCode(), pin: PIN } })

    const responses = []
    for (let index = 0; index < 11; index += 1) responses.push(await attempt())

    expect(responses.slice(0, 10).every((response) => response.status === 401)).toBe(true)
    expect(responses[10].status).toBe(429)
  })
})

describe('failed attempts', () => {
  test('simultaneous guesses cannot exceed the limit, and ten failures block', async () => {
    const { activation_code, member } = await addMember('colaborador')
    const device = (await activateCode(activation_code)).device_credential
    const guess = () => signIn(device, '907461')

    const burst = await Promise.all(Array.from({ length: 12 }, guess))
    const whileLocked = await signIn(device)
    await runSql(`update private.member_access set locked_until = null where member_id = '${member.id}'`)
    for (let index = 0; index < 5; index += 1) await guess()
    const whileBlocked = await signIn(device)

    expect(burst.filter((response) => response.status === 401)).toHaveLength(5)
    expect(burst.filter((response) => response.status === 429)).toHaveLength(7)
    expect(whileLocked.status).toBe(429)
    expect(whileBlocked.body.error.code).toBe('acceso_bloqueado')
  })
})

describe('sessions', () => {
  test('refresh needs the device credential of the same person', async () => {
    const { activation_code } = await addMember('gestor')
    const gestor = await activateCode(activation_code)
    const body = { refresh_token: gestor.refresh_token, device_credential: admin.device_credential }

    const otherDevice = await call(refresh, { body })
    const session = await signIn(gestor.device_credential)
    const ownDevice = await call(refresh, {
      body: { refresh_token: session.body.refresh_token, device_credential: gestor.device_credential },
    })

    expect(otherDevice.status).toBe(401)
    expect(ownDevice.status).toBe(200)
  })

  test('logout ends the access token immediately', async () => {
    const session = await signIn(admin.device_credential)

    await call(logout, { token: session.body.access_token })
    const profile = await call(me, { token: session.body.access_token })

    expect(profile.status).toBe(401)
  })

  test('reset invalidates the PIN, the device and earlier sessions', async () => {
    const { activation_code, member } = await addMember('colaborador')
    const before = await activateCode(activation_code)

    const response = await call(reset, { token: admin.access_token, params: { id: member.id } })
    const oldToken = await call(me, { token: before.access_token })
    const oldPin = await signIn(before.device_credential)
    const oldRefresh = await call(refresh, {
      body: { refresh_token: before.refresh_token, device_credential: before.device_credential },
    })
    const after = await activateCode(response.body.activation_code)

    expect([oldToken.status, oldPin.status, oldRefresh.status]).toEqual([401, 401, 401])
    expect(after.member.id).toBe(member.id)
  })

  test('only an admin creates members, and never in another family', async () => {
    const { activation_code } = await addMember('gestor')
    const gestor = await activateCode(activation_code)
    const other = await createFamily()

    const byGestor = await call(createMember, { token: gestor.access_token, body: { display_name: 'X', role: 'admin' } })
    const acrossFamilies = await call(reset, { token: admin.access_token, params: { id: other.memberId } })
    const anonymous = await call(createMember, { body: { display_name: 'X', role: 'admin' } })

    expect([byGestor.status, acrossFamilies.status, anonymous.status]).toEqual([403, 404, 401])
  })
})

test('openapi.json documents every route', async () => {
  const response = await openapi()
  const document = await response.json()

  expect(Object.keys(document.paths)).toEqual(expect.arrayContaining([
    '/api/v1/auth/activate', '/api/v1/auth/login', '/api/v1/auth/refresh', '/api/v1/auth/logout',
    '/api/v1/me', '/api/v1/members', '/api/v1/members/{id}/reset',
  ]))
})
