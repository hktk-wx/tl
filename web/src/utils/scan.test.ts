import { describe, expect, it } from 'vitest'
import type { Product } from '../lib/types'
import { findProductByBarcode } from './scan'

function product(id: string, barcode?: string, active = true): Product {
  return {
    id,
    name: `商品${id}`,
    brand: '测试',
    category: '油漆',
    spec: '5L',
    unit: '桶',
    active,
    barcode,
    prices: { cost: 10, retail: 20 },
    priceHistory: [],
    lowStock: 1,
  }
}

describe('findProductByBarcode', () => {
  it('按条码精确匹配并忽略首尾空格与大小写', () => {
    const list = [product('a', '6901234567890'), product('b', 'ABC-01')]
    expect(findProductByBarcode(list, ' 6901234567890 ')?.id).toBe('a')
    expect(findProductByBarcode(list, 'abc-01')?.id).toBe('b')
  })

  it('优先返回在售商品，停用商品只作兜底', () => {
    const list = [product('off', '123', false), product('on', '123', true)]
    expect(findProductByBarcode(list, '123')?.id).toBe('on')
  })

  it('无法匹配时返回 undefined', () => {
    expect(findProductByBarcode([product('a', '111')], '222')).toBeUndefined()
    expect(findProductByBarcode([product('a', undefined)], '')).toBeUndefined()
  })
})
