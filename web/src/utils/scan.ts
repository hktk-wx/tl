import type { Product } from '../lib/types'

/** 根据扫码 / 拍照识别出的条码内容匹配商品；优先在售商品。 */
export function findProductByBarcode(products: Product[], raw: string): Product | undefined {
  const code = raw.trim().toLowerCase()
  if (!code) return undefined
  const same = (p: Product) => (p.barcode ?? '').trim().toLowerCase() === code
  return products.find((p) => p.active && same(p)) ?? products.find(same)
}
