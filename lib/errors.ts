import { z } from 'zod'

const ERRORS = {
  datos_invalidos: [400, 'Revisa los datos enviados.'],
  no_autenticado: [401, 'Tienes que entrar de nuevo.'],
  credenciales_invalidas: [401, 'El código, el PIN o el dispositivo no son correctos.'],
  sin_permiso: [403, 'No tienes permiso para hacer esto.'],
  acceso_bloqueado: [403, 'El acceso está bloqueado. Pide un código nuevo al administrador.'],
  no_encontrado: [404, 'No se encontró.'],
  ya_reservado: [409, 'Otra persona ya lo reservó.'],
  no_disponible: [409, 'El producto ya no está en ese estado.'],
  ultimo_admin: [409, 'La familia necesita al menos un administrador.'],
  pin_obvio: [422, 'Ese PIN es demasiado fácil. Elige otro.'],
  acceso_bloqueado_temporal: [429, 'Demasiados intentos. Espera 15 minutos.'],
  demasiados_intentos: [429, 'Demasiados intentos. Inténtalo más tarde.'],
  error_interno: [500, 'Algo falló. Inténtalo de nuevo.'],
} as const

export type ErrorCode = keyof typeof ERRORS

export const isErrorCode = (value: string): value is ErrorCode => value in ERRORS

export class AppError extends Error {
  constructor(readonly code: ErrorCode, readonly publicMessage?: string) {
    super(code)
  }
}

function errorResponse(code: ErrorCode, publicMessage?: string) {
  const [status, defaultMessage] = ERRORS[code]
  const message = publicMessage ?? defaultMessage
  return Response.json({ error: { code, message } }, { status })
}

type Handler<Context> = (request: Request, context: Context) => Promise<Response>

export function route<Context>(handler: Handler<Context>): Handler<Context> {
  return async (request, context) => {
    try {
      const response = await handler(request, context)
      response.headers.set('Cache-Control', 'no-store')
      return response
    } catch (error) {
      if (error instanceof AppError) return errorResponse(error.code, error.publicMessage)
      // A ZodError reaching this point is server misconfiguration, not caller input.
      // Only the error name: messages and bodies may carry PINs or tokens.
      console.error('Unhandled API error', error instanceof Error ? error.name : typeof error)
      return errorResponse('error_interno')
    }
  }
}

export function parseInput<Schema extends z.ZodType>(schema: Schema, value: unknown): z.infer<Schema> {
  const result = schema.safeParse(value)
  if (!result.success) throw new AppError('datos_invalidos')
  return result.data
}

export async function readBody<Schema extends z.ZodType>(request: Request, schema: Schema): Promise<z.infer<Schema>> {
  const body: unknown = await request.json().catch(() => {
    throw new AppError('datos_invalidos')
  })
  return parseInput(schema, body)
}
