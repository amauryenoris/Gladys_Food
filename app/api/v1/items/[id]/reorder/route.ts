import { itemActionRoute } from '@/lib/item-action-route'

export const POST = itemActionRoute('reorder_item', ['admin', 'gestor'], 201)
