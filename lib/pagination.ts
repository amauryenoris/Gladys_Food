import { z } from 'zod'
import { AppError, parseInput } from './errors'

const DEFAULT_LIMIT = 50
const MAX_LIMIT = 100

export const pageQuery = z.object({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
})

export function decodeCursor<Schema extends z.ZodType>(cursor: string | undefined, schema: Schema): z.infer<Schema> | null {
  if (!cursor) return null
  try {
    return parseInput(schema, JSON.parse(Buffer.from(cursor, 'base64url').toString()))
  } catch {
    throw new AppError('datos_invalidos')
  }
}

// The query asks for one row more than the limit to know whether another page exists.
export function toPage<Item>(rows: { item: Item; key: unknown[] }[], limit: number) {
  const page = rows.slice(0, limit)
  const next = rows.length > limit ? page[page.length - 1].key : null
  return {
    data: page.map((row) => row.item),
    next_cursor: next && Buffer.from(JSON.stringify(next)).toString('base64url'),
  }
}

export const readQuery = <Schema extends z.ZodType>(request: Request, schema: Schema) =>
  parseInput(schema, Object.fromEntries(new URL(request.url).searchParams))
