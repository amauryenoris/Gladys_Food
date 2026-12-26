import { z } from 'zod'
import { member, role } from './auth'

export const createMemberRequest = z.object({ display_name: z.string().trim().min(1).max(60), role })

export const accessCode = z.object({ activation_code: z.string(), expires_at: z.iso.datetime() })
export const createMemberResponse = accessCode.extend({ member })

export const meResponse = z.object({
  member,
  family: z.object({ id: z.uuid(), name: z.string(), timezone: z.string() }),
})

export const updateMemberRequest = z
  .object({ display_name: z.string().trim().min(1).max(60), role })
  .partial()
  .refine((value) => Object.keys(value).length > 0)

export const memberCursor = z.tuple([z.string(), z.uuid()])
export const memberResponse = z.object({ member })
export const memberList = z.object({ data: z.array(member), next_cursor: z.string().nullable() })
