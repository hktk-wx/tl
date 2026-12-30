import type { Product } from '../lib/types'

/** 店内码：WX + 6 位流水号（Code128 可编码，且不会与厂家条码冲突）。 */
export const INTERNAL_BARCODE_PREFIX = 'WX'

/** 取下一个未被占用的店内码。 */
export function nextInternalBarcode(products: Pick<Product, 'barcode'>[]): string {
  const used = new Set(
    products
      .map((p) => (p.barcode ?? '').trim().toLowerCase())
      .filter(Boolean),
  )
  let max = 0
  for (const code of used) {
    const m = /^wx(\d+)$/.exec(code)
    if (m) max = Math.max(max, parseInt(m[1], 10))
  }
  let n = max + 1
  let code = ''
  do {
    code = `${INTERNAL_BARCODE_PREFIX}${String(n).padStart(6, '0')}`
    n += 1
  } while (used.has(code.toLowerCase()))
  return code
}

/** 同一商品只保留一个有效条码；空码自动补店内码，重复码让后出现的商品重新生成。 */
export function normalizeProductBarcodes(products: Product[]): void {
  const seen = new Set<string>()
  for (const p of products) {
    let code = (p.barcode ?? '').trim()
    if (!code || seen.has(code.toLowerCase())) {
      code = nextInternalBarcode(products)
    }
    p.barcode = code
    seen.add(code.toLowerCase())
  }
}
