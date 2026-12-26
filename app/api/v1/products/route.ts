import { readBody, route } from '@/lib/errors'
import { pageQuery, readQuery } from '@/lib/pagination'
import { createProductRequest } from '@/lib/schemas/products'
import { addProduct, listProducts } from '@/lib/services/products'
import { requireMember, requireRole } from '@/lib/supabase/user-client'

export const GET = route(async (request) => {
  const actor = await requireMember(request)
  return Response.json(await listProducts(actor, readQuery(request, pageQuery)))
})

export const POST = route(async (request) => {
  const actor = await requireRole(request, 'admin', 'gestor')
  const input = await readBody(request, createProductRequest)
  return Response.json({ product: await addProduct(actor, input) }, { status: 201 })
})
