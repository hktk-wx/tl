import { describe, it, expect } from 'vitest'
import { productInventory, topProducts, txItems } from './calc'
import type { FinanceState, Tx } from '../lib/types'

const base: FinanceState = {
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

const sale: Tx = {
  id: 't1',
  type: 'sale',
  category: 'paint',
  amount: 840,
  date: '2026-01-05',
  time: '10:00',
  items: [
    { productId: 'p1', productName: '乳胶漆', qty: 2, unitPrice: 320, amount: 640 },
    { productId: 'p4', productName: '腻子粉', qty: 4, unitPrice: 50, amount: 200 },
  ],
}

describe('一笔账多种商品', () => {
  it('txItems 返回全部明细', () => {
    expect(txItems(sale)).toHaveLength(2)
  })

  it('库存按每种商品分别扣减', () => {
    const purchase: Tx = {
      id: 't2',
      type: 'purchase',
      category: 'paint',
      amount: 1600,
      date: '2026-01-04',
      time: '09:00',
      items: [{ productId: 'p1', productName: '乳胶漆', qty: 10, unitPrice: 160, amount: 1600 }],
    }
    const state: FinanceState = { ...base, transactions: [purchase, sale] }
    expect(productInventory('p1', state)).toBe(8)
    expect(productInventory('p4', state)).toBe(-4)
  })

  it('topProducts 汇总每项商品', () => {
    const top = topProducts([sale])
    expect(top.find((t) => t.productId === 'p1')?.qty).toBe(2)
    expect(top.find((t) => t.productId === 'p4')?.qty).toBe(4)
  })

  it('旧单商品数据仍能统计', () => {
    const legacy: Tx = {
      id: 't3',
      type: 'sale',
      category: 'paint',
      amount: 320,
      date: '2026-01-05',
      time: '11:00',
      productId: 'p1',
      productName: '乳胶漆',
      qty: 1,
      unitPrice: 320,
    }
    expect(txItems(legacy)).toHaveLength(1)
    expect(productInventory('p1', { ...base, transactions: [legacy] })).toBe(-1)
  })
})
