import { createClient } from '@supabase/supabase-js'
import { readSupabaseConfig } from '@/lib/env'
import { AppError } from '@/lib/errors'

export function createUserClient(accessToken?: string) {
  const { url, key } = readSupabaseConfig()
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {},
  })
}

export function readBearer(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1]
  if (!token) throw new AppError('no_autenticado')
  return token
}

export type Actor = Awaited<ReturnType<typeof requireMember>>
export type Role = 'admin' | 'gestor' | 'miembro' | 'colaborador'

export async function requireRole(request: Request, ...roles: Role[]) {
  const actor = await requireMember(request)
  if (!roles.includes(actor.member.role)) throw new AppError('sin_permiso')
  return actor
}

export async function requireMember(request: Request) {
  const token = readBearer(request)
  const client = createUserClient(token)
  const { data: auth, error } = await client.auth.getUser(token)
  if (error || !auth.user) throw new AppError('no_autenticado')

  // RLS returns nothing once the session has been closed.
  const { data: member } = await client
    .from('members')
    .select('id, family_id, display_name, role')
    .eq('user_id', auth.user.id)
    .maybeSingle()
  if (!member) throw new AppError('no_autenticado')

  return { client, userId: auth.user.id, member }
}
