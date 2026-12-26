import { readSupabaseConfig } from '@/lib/env'
import { AppError } from '@/lib/errors'
import { createUserClient } from '@/lib/supabase/user-client'
import { adminClient, rpc } from './admin'
import { hashSecret } from './codes'

type Session = { access_token: string; refresh_token: string; expires_at?: number }

const toTokens = ({ access_token, refresh_token, expires_at }: Session) => ({
  access_token,
  refresh_token,
  expires_at: expires_at!,
})

export async function issueSession(userId: string) {
  const admin = adminClient()
  const { data: found, error: userError } = await admin.auth.admin.getUserById(userId)
  if (userError || !found.user?.email) throw new Error('auth user not found')

  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: found.user.email })
  if (link.error) throw new Error('generateLink failed')

  const { data, error } = await createUserClient().auth.verifyOtp({
    token_hash: link.data.properties.hashed_token,
    type: 'email',
  })
  if (error || !data.session) throw new Error('verifyOtp failed')
  return toTokens(data.session)
}

export async function refreshSession(deviceCredential: string, refreshToken: string) {
  const [access] = await rpc<{ user_id: string }[]>('find_device_access', {
    p_device_hash: hashSecret(deviceCredential),
  })
  if (!access) throw new AppError('credenciales_invalidas')

  const { data, error } = await createUserClient().auth.refreshSession({ refresh_token: refreshToken })
  if (error || !data.session || data.session.user.id !== access.user_id) {
    throw new AppError('credenciales_invalidas')
  }
  return toTokens(data.session)
}

export async function closeSession(accessToken: string) {
  const { url, key } = readSupabaseConfig()
  const response = await fetch(`${url}/auth/v1/logout?scope=local`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) throw new AppError('no_autenticado')
}
