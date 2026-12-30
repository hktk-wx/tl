import { describe, it, expect } from 'vitest'
import { addProduct, addTx, updateTx } from './ledger'
import { nextInternalBarcode, normalizeProductBarcodes } from '../utils/barcode'
import type { FinanceState, Product } from './types'
import type { ProductInput } from './types'

function emptyState(): FinanceState {
  return {
    version: 1,
    budget: 0,
    savingsGoal: 0,
    transactions: [],
    products: [],
    productCategories: [],
    stockAdjustments: [],
    partners: [],
    credits: [],
    bills: [],
    settings: { darkMode: false, elderMode: false, visibility: 'sales' },
  }
}

function product(over: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    name: '立邦净味120',
    brand: '立邦',
    category: '油漆',
    spec: '5L',
    unit: '桶',
    barcode: '6901234567890',
    active: true,
    prices: { cost: 100, retail: 320 },
    priceHistory: [],
    lowStock: 5,
    ...over,
  }
}

function inputOf(p: Product): ProductInput {
  const { id: _id, priceHistory: _history, ...fields } = p
  return fields
}

describe('商品条码', () => {
  it('店内码按顺序生成并跳过已占用的码', () => {
    expect(nextInternalBarcode([])).toBe('WX000001')
    expect(
      nextInternalBarcode([
        { barcode: 'WX000001' },
        { barcode: 'WX000005' },
        { barcode: '6901234567890' },
        { barcode: 'wx000003' },
      ]),
    ).toBe('WX000006')
  })

  it('新增商品：有厂家码就保存厂家码，没有就自动生成店内码', () => {
    const s = emptyState()
    const withFactory = addProduct(s, inputOf(product({ barcode: '6901234567890' })))
    const internal = addProduct(s, inputOf(product({ barcode: undefined, name: '腻子粉' })))
    expect(withFactory.barcode).toBe('6901234567890')
    expect(internal.barcode).toBe('WX000001')
  })

  it('旧商品空条码、重复条码会被规范化', () => {
    const s = emptyState()
    s.products = [
      product({ id: 'a', barcode: '' }),
      product({ id: 'b', barcode: '6901234567890' }),
      product({ id: 'c', barcode: '6901234567890' }),
    ]
    normalizeProductBarcodes(s.products)
    expect(new Set(s.products.map((p) => p.barcode)).size).toBe(3)
    expect(s.products[0].barcode).toBe('WX000001')
    expect(s.products[2].barcode).toBe('WX000002')
  })
})

describe('进货自动更新最新进价', () => {
  it('新增进货后更新进价并保留调价历史', () => {
    const s = emptyState()
    s.products = [product()]
    addTx(s, {
      type: 'purchase',
      category: 'paint',
      amount: 240,
      date: '2026-12-01',
      time: '09:00',
      items: [{ productId: 'p1', productName: '立邦净味120', qty: 2, unitPrice: 120, amount: 240 }],
    })
    expect(s.products[0].prices.cost).toBe(120)
    expect(s.products[0].priceHistory[0]).toMatchObject({
      type: 'cost',
      from: 100,
      to: 120,
      date: '2026-12-01',
    })
  })

  it('按发生时间取最近一次进货，修改旧进货不会覆盖最新进价', () => {
    const s = emptyState()
    s.products = [product()]
    addTx(s, {
      type: 'purchase', category: 'paint', amount: 120, date: '2026-12-01', time: '09:00',
      items: [{ productId: 'p1', qty: 1, unitPrice: 120, amount: 120 }],
    })
    const newer = addTx(s, {
      type: 'purchase', category: 'paint', amount: 110, date: '2026-12-05', time: '09:00',
      items: [{ productId: 'p1', qty: 1, unitPrice: 110, amount: 110 }],
    })
    const older = s.transactions.find((t) => t.date === '2026-12-01')!
    updateTx(s, older.id, {
      items: [{ productId: 'p1', qty: 1, unitPrice: 95, amount: 95 }],
      amount: 95,
    })
    expect(s.products[0].prices.cost).toBe(110)
    updateTx(s, newer.id, {
      items: [{ productId: 'p1', qty: 1, unitPrice: 105, amount: 105 }],
      amount: 105,
    })
    expect(s.products[0].prices.cost).toBe(105)
    expect(s.products[0].priceHistory[0]).toMatchObject({ type: 'cost', from: 110, to: 105 })
  })
})
