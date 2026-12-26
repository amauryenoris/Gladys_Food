// The secret key is read only inside lib/server/pin.
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { readSupabaseConfig } from '@/lib/env'

const secretKey = z.string().startsWith('sb_secret_')

export function adminClient() {
  return createClient(readSupabaseConfig().url, secretKey.parse(process.env.SUPABASE_SECRET_KEY), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export async function rpc<Row>(name: string, args: Record<string, unknown>) {
  const { data, error } = await adminClient().rpc(name, args)
  if (error) throw new Error(`rpc ${name} failed: ${error.code}`)
  return data as Row
}
