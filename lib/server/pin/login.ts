import { AppError } from '@/lib/errors'
import { readMember } from './activate'
import { rpc } from './admin'
import { hashSecret } from './codes'
import { verifyPin } from './pin'
import { issueSession } from './session'

type Attempt = { outcome: 'allowed' | 'locked' | 'blocked' | 'unknown'; member_id: string; user_id: string; pin_hash: string }

export async function loginWithPin(input: { device_credential: string; pin: string }) {
  const [attempt] = await rpc<Attempt[]>('start_pin_attempt', {
    p_device_hash: hashSecret(input.device_credential),
  })
  if (attempt.outcome === 'locked') throw new AppError('acceso_bloqueado_temporal')
  if (attempt.outcome === 'blocked') throw new AppError('acceso_bloqueado')
  if (attempt.outcome !== 'allowed' || !(await verifyPin(attempt.pin_hash, input.pin))) {
    throw new AppError('credenciales_invalidas')
  }

  await rpc('clear_pin_attempts', { p_member_id: attempt.member_id })
  return { ...(await issueSession(attempt.user_id)), member: await readMember(attempt.member_id) }
}
