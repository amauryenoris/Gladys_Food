import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const PROJECT_REF = 'ayfryoznvxrxdwzozqsr'

export async function management(path, init = {}) {
  const token = readFileSync(join(homedir(), '.gladys', 'supabase-token.txt'), 'utf8').trim()
  const response = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  })
  const text = await response.text()
  if (!response.ok) throw new Error(`${response.status} ${path}: ${text}`)
  return text ? JSON.parse(text) : null
}

export const runSql = (query) =>
  management('/database/query', { method: 'POST', body: JSON.stringify({ query }) })
