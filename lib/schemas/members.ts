import { z } from 'zod'
import { member, role } from './auth'

export const createMemberRequest = z.object({ display_name: z.string().trim().min(1).max(60), role })
export const memberId = z.uuid()

export const accessCode = z.object({ activation_code: z.string(), expires_at: z.iso.datetime() })
export const createMemberResponse = accessCode.extend({ member })

export const meResponse = z.object({
  member,
  family: z.object({ id: z.uuid(), name: z.string(), timezone: z.string() }),
})
