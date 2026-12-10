import { brand } from '../config/brand'
import { requireCurrentUser } from './authService'
import { apiRequest, isApiEnabled } from './http'
import { simulateNetwork } from './mock/network'

/** La pastelería de quien entró. El slug arma su link para clientes. */
export type Shop = {
  id: string
  name: string
  slug: string
}

/*
  Con la API: GET /api/shop.
  En modo muestra solo hay una pastelería, la de brand.ts.
*/
export async function getMyShop(): Promise<Shop> {
  if (isApiEnabled()) return apiRequest<Shop>('GET', '/shop')
  await simulateNetwork()
  requireCurrentUser()
  return { id: brand.slug, name: brand.name, slug: brand.slug }
}
