import { z } from 'zod'

const schema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().startsWith('sb_publishable_'),
})

export function readSupabaseConfig() {
  const env = schema.parse(process.env)
  return { url: env.SUPABASE_URL, key: env.SUPABASE_PUBLISHABLE_KEY }
}
