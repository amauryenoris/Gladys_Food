import type { z } from 'zod'
import { decodeCursor, pageQuery, toPage } from '@/lib/pagination'
import { memberCursor, updateMemberRequest } from '@/lib/schemas/members'
import { unwrap } from '@/lib/supabase/errors'
import type { Actor } from '@/lib/supabase/user-client'

export async function listMembers({ client }: Actor, query: z.infer<typeof pageQuery>) {
  const after = decodeCursor(query.cursor, memberCursor)
  const rows = unwrap(
    await client.rpc('list_members', {
      p_after_created_at: after?.[0] ?? null,
      p_after_id: after?.[1] ?? null,
      p_limit: query.limit + 1,
    }),
  )
  return toPage(rows, query.limit)
}

export async function updateMember({ client }: Actor, id: string, changes: z.infer<typeof updateMemberRequest>) {
  return unwrap(
    await client.rpc('update_member', {
      p_member_id: id,
      p_name: changes.display_name ?? null,
      p_role: changes.role ?? null,
    }),
  )
}

export async function removeMember({ client }: Actor, id: string) {
  return unwrap(await client.rpc('remove_member', { p_member_id: id })) as string | null
}
