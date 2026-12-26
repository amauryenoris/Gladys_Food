import { AppError } from '@/lib/errors'
import { adminClient, rpc } from './admin'
import { createDeviceCredential, hashSecret, normalizeCode } from './codes'
import { hashPin, isObviousPin } from './pin'
import { issueSession } from './session'

const ACTIVATIONS_PER_HOUR = 10

export async function readMember(memberId: string) {
  const { data } = await adminClient().from('members').select('id, display_name, role').eq('id', memberId).single()
  if (!data) throw new Error('member not found')
  return data
}

export async function activateDevice(input: { code: string; pin: string }, ip: string) {
  if (isObviousPin(input.pin)) throw new AppError('pin_obvio')

  const isAllowed = await rpc<boolean>('register_activation_attempt', {
    p_ip_hash: hashSecret(ip),
    p_limit: ACTIVATIONS_PER_HOUR,
  })
  if (!isAllowed) throw new AppError('demasiados_intentos')

  const deviceCredential = createDeviceCredential()
  const [access] = await rpc<{ member_id: string; user_id: string }[]>('complete_activation', {
    p_code_hash: hashSecret(normalizeCode(input.code)),
    p_pin_hash: await hashPin(input.pin),
    p_device_hash: hashSecret(deviceCredential),
  })
  if (!access) throw new AppError('credenciales_invalidas')

  return {
    ...(await issueSession(access.user_id)),
    member: await readMember(access.member_id),
    device_credential: deviceCredential,
  }
}
