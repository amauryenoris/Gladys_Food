import { z } from 'zod'
import { pageQuery } from './pagination'
import * as auth from './schemas/auth'
import * as items from './schemas/items'
import * as products from './schemas/products'
import * as members from './schemas/members'
import * as orders from './schemas/orders'
import * as reports from './schemas/reports'

type Operation = {
  method: 'get' | 'post' | 'patch' | 'delete'
  query?: z.ZodObject
  headers?: string[]
  path: string
  summary: string
  isPublic?: boolean
  request?: z.ZodType
  response?: z.ZodType
  contentType?: string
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
  { method: 'get', path: '/api/v1/members', summary: 'Familiares', query: pageQuery, response: members.memberList },
  { method: 'patch', path: '/api/v1/members/{id}', summary: 'Cambiar nombre o rol', request: members.updateMemberRequest, response: members.memberResponse },
  { method: 'delete', path: '/api/v1/members/{id}', summary: 'Quitar un familiar', status: 204 },
  { method: 'get', path: '/api/v1/products', summary: 'Catálogo', query: pageQuery, response: products.productList },
  { method: 'post', path: '/api/v1/products', summary: 'Crear en el catálogo', request: products.createProductRequest, response: products.productResponse, status: 201 },
  { method: 'patch', path: '/api/v1/products/{id}', summary: 'Editar el catálogo', request: products.updateProductRequest, response: products.productResponse },
  { method: 'get', path: '/api/v1/items', summary: 'Lista', query: items.listItemsQuery, response: items.itemList },
  { method: 'post', path: '/api/v1/items', summary: 'Agregar a la lista', headers: ['Idempotency-Key'], request: items.createItemRequest, response: items.createItemResponse, status: 201 },
  { method: 'patch', path: '/api/v1/items/{id}', summary: 'Editar', request: items.updateItemRequest, response: items.itemResponse },
  { method: 'delete', path: '/api/v1/items/{id}', summary: 'Borrar', status: 204 },
  { method: 'post', path: '/api/v1/items/{id}/claim', summary: 'Reservar', response: items.itemResponse },
  { method: 'post', path: '/api/v1/items/{id}/buy', summary: 'Marcar como comprado', response: items.itemResponse },
  { method: 'post', path: '/api/v1/items/{id}/release', summary: 'Soltar', response: items.itemResponse },
  { method: 'post', path: '/api/v1/items/{id}/deliver', summary: 'Confirmar entrega', response: items.itemResponse },
  { method: 'post', path: '/api/v1/items/{id}/reorder', summary: 'Pedir de nuevo', response: items.itemResponse, status: 201 },
  { method: 'get', path: '/api/v1/orders', summary: 'Pedidos', query: orders.listOrdersQuery, response: orders.orderList },
  { method: 'post', path: '/api/v1/orders', summary: 'Registrar un pedido', request: orders.createOrderRequest, response: orders.orderResponse, status: 201 },
  { method: 'get', path: '/api/v1/orders/{id}', summary: 'Ver un pedido', response: orders.orderResponse },
  { method: 'patch', path: '/api/v1/orders/{id}', summary: 'Corregir un pedido', request: orders.updateOrderRequest, response: orders.orderResponse },
  { method: 'post', path: '/api/v1/orders/{id}/deliver', summary: 'Confirmar la entrega del pedido', response: orders.orderResponse },
  { method: 'post', path: '/api/v1/orders/{id}/cancel', summary: 'Cancelar un pedido', response: orders.orderResponse },
  { method: 'get', path: '/api/v1/reports/history', summary: 'Historial de compras', query: reports.monthlyQuery, response: reports.purchaseHistory },
  { method: 'get', path: '/api/v1/reports/monthly', summary: 'Resumen mensual', query: reports.monthlyQuery, response: reports.monthlyReport },
  { method: 'get', path: '/api/v1/reports/monthly.csv', summary: 'Resumen mensual en CSV', query: reports.monthlyQuery, contentType: 'text/csv' },
]

const json = (schema: z.ZodType) => ({ 'application/json': { schema: z.toJSONSchema(schema, { io: 'input' }) } })

const errorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) })

function parameters({ path, query, headers = [] }: Operation) {
  const inPath = path.includes('{id}') ? [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }] : []
  const inQuery = Object.entries(query?.shape ?? {}).map(([name, schema]) => ({
    name, in: 'query', required: !(schema as z.ZodType).safeParse(undefined).success, schema: z.toJSONSchema(schema as z.ZodType, { io: 'input' }),
  }))
  const inHeader = headers.map((name) => ({ name, in: 'header', required: false, schema: { type: 'string', format: 'uuid' } }))
  return [...inPath, ...inQuery, ...inHeader]
}

function describe(operation: Operation) {
  const { summary, isPublic, request, response, contentType, status = 200 } = operation
  return {
    summary,
    security: isPublic ? [] : [{ bearer: [] }],
    parameters: parameters(operation),
    ...(request && { requestBody: { required: true, content: json(request) } }),
    responses: {
      [status]: { description: 'Correcto', ...(response && { content: json(response) }), ...(contentType && { content: { [contentType]: {} } }) },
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
