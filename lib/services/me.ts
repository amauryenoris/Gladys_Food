import { AppError } from '@/lib/errors'
import type { requireMember } from '@/lib/supabase/user-client'

export async function getProfile({ client, member }: Awaited<ReturnType<typeof requireMember>>) {
  const { data: family } = await client
    .from('families')
    .select('id, name, timezone')
    .eq('id', member.family_id)
    .maybeSingle()
  if (!family) throw new AppError('no_encontrado')

  const { id, display_name, role } = member
  return { member: { id, display_name, role }, family }
}
