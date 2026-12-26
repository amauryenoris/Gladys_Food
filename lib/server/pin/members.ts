import { randomUUID } from 'node:crypto'
import { AppError } from '@/lib/errors'
import { adminClient, rpc } from './admin'
import { issueCode } from './codes'

// Never receives mail: it only exists because Supabase Auth needs an address.
const INTERNAL_DOMAIN = 'members.gladys.invalid'

async function createAuthUser() {
  const { data, error } = await adminClient().auth.admin.createUser({
    email: `${randomUUID()}@${INTERNAL_DOMAIN}`,
    email_confirm: true,
  })
  if (error || !data.user) throw new Error('createUser failed')
  return data.user.id
}

async function withNewUser<Result>(work: (userId: string) => Promise<Result>) {
  const userId = await createAuthUser()
  try {
    return await work(userId)
  } catch (error) {
    await adminClient().auth.admin.deleteUser(userId)
    throw error
  }
}

export async function bootstrapFamily(familyName: string, adminName: string) {
  const issued = issueCode()
  const memberId = await withNewUser((userId) =>
    rpc<string>('bootstrap_family', {
      p_family_name: familyName, p_admin_name: adminName, p_user_id: userId,
      p_code_hash: issued.hash, p_expires_at: issued.expiresAt,
    }),
  )
  return { memberId, activationCode: issued.code, expiresAt: issued.expiresAt }
}

export async function createMember(actorUserId: string, input: { display_name: string; role: string }) {
  const issued = issueCode()
  const id = await withNewUser(async (userId) => {
    const memberId = await rpc<string | null>('create_member', {
      p_actor_user_id: actorUserId, p_user_id: userId, p_name: input.display_name, p_role: input.role,
      p_code_hash: issued.hash, p_expires_at: issued.expiresAt,
    })
    if (!memberId) throw new AppError('sin_permiso')
    return memberId
  })
  return { member: { id, ...input }, activation_code: issued.code, expires_at: issued.expiresAt }
}

// Replacing the auth user drops every earlier token, password or e-mail at once.
export async function resetAccess(actorUserId: string | null, memberId: string) {
  const issued = issueCode()
  const oldUserId = await withNewUser(async (userId) => {
    const [result] = await rpc<{ is_reset: boolean; old_user_id: string | null }[]>('reset_member_access', {
      p_actor_user_id: actorUserId, p_member_id: memberId, p_new_user_id: userId,
      p_code_hash: issued.hash, p_expires_at: issued.expiresAt,
    })
    if (!result.is_reset) throw new AppError('no_encontrado')
    return result.old_user_id
  })
  if (oldUserId) {
    const { error } = await adminClient().auth.admin.deleteUser(oldUserId)
    if (error) throw new Error('deleteUser failed')
  }
  return { activation_code: issued.code, expires_at: issued.expiresAt }
}

// Access is already revoked in the database; this removes the orphaned auth user.
export async function deleteAuthUser(userId: string) {
  const { error } = await adminClient().auth.admin.deleteUser(userId)
  if (error) throw new Error('deleteUser failed')
}
