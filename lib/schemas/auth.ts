import { z } from 'zod'

const pin = z.string().regex(/^\d{6}$/)
const deviceCredential = z.string().min(20).max(100)

export const activateRequest = z.object({ code: z.string().min(16).max(40), pin })
export const loginRequest = z.object({ device_credential: deviceCredential, pin })
export const refreshRequest = z.object({ device_credential: deviceCredential, refresh_token: z.string().min(1).max(500) })

export const role = z.enum(['admin', 'gestor', 'miembro', 'colaborador'])
export const member = z.object({ id: z.uuid(), display_name: z.string(), role })
export const session = z.object({ access_token: z.string(), refresh_token: z.string(), expires_at: z.number() })
export const loginResponse = session.extend({ member })
export const activateResponse = loginResponse.extend({ device_credential: z.string() })
