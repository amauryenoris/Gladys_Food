import { orderActionRoute } from '@/lib/order-action-route'

export const POST = orderActionRoute('deliver_order', ['admin', 'gestor'])
