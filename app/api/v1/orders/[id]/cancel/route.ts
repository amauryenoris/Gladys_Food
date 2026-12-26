import { orderActionRoute } from '@/lib/order-action-route'

export const POST = orderActionRoute('cancel_order', ['admin', 'gestor', 'miembro'])
