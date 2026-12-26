import { readSupabaseConfig } from '@/lib/env'
import { checkSupabase } from '@/lib/health'

export const dynamic = 'force-dynamic'

export async function GET() {
  const supabase = await checkSupabase(readSupabaseConfig())
  return Response.json({ supabase }, { headers: { 'Cache-Control': 'no-store' } })
}
