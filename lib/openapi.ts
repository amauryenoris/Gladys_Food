import { z } from 'zod'
import * as auth from './schemas/auth'
import * as members from './schemas/members'

type Operation = {
  method: 'get' | 'post'
  path: string
  summary: string
  isPublic?: boolean
  request?: z.ZodType
  response?: z.ZodType
  status?: number
}

const operations: Operation[] = [
  { method: 'post', path: '/api/v1/auth/activate', summary: 'Activar un teléfono', isPublic: true, request: auth.activateRequest, response: auth.activateResponse },
  { method: 'post', path: '/api/v1/auth/login', summary: 'Entrar con PIN', isPublic: true, request: auth.loginRequest, response: auth.loginResponse },
  { method: 'post', path: '/api/v1/auth/refresh', summary: 'Renovar la sesión', isPublic: true, request: auth.refreshRequest, response: auth.session },
  { method: 'post', path: '/api/v1/auth/logout', summary: 'Cerrar la sesión', status: 204 },
  { method: 'get', path: '/api/v1/me', summary: 'Mi perfil', response: members.meResponse },
  { method: 'post', path: '/api/v1/members', summary: 'Crear un familiar', request: members.createMemberRequest, response: members.createMemberResponse, status: 201 },
  { method: 'post', path: '/api/v1/members/{id}/reset', summary: 'Restablecer un acceso', response: members.accessCode },
]

const json = (schema: z.ZodType) => ({ 'application/json': { schema: z.toJSONSchema(schema) } })

const errorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) })

function describe({ path, summary, isPublic, request, response, status = 200 }: Operation) {
  return {
    summary,
    security: isPublic ? [] : [{ bearer: [] }],
    parameters: path.includes('{id}') ? [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }] : [],
    ...(request && { requestBody: { required: true, content: json(request) } }),
    responses: {
      [status]: { description: 'Correcto', ...(response && { content: json(response) }) },
      default: { description: 'Error', content: json(errorSchema) },
    },
  }
}

export function buildOpenApi() {
  const paths: Record<string, Record<string, unknown>> = {}
  for (const operation of operations) {
    paths[operation.path] = { ...paths[operation.path], [operation.method]: describe(operation) }
  }
  return {
    openapi: '3.1.0',
    info: { title: 'API de comida familiar', version: '1' },
    components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } } },
    paths,
  }
}
