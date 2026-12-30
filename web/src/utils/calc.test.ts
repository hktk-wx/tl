import { describe, it, expect } from 'vitest'
import { createSeedState } from '../data/seedFinance'
import {
  todayIso,
  todayStats,
  sumBy,
  periodStats,
  budgetInfo,
  productInventory,
  openBalance,
  receivableTotal,
  payableTotal,
  categoryTotals,
  last7Days,
  topProducts,
  visiblePriceTypes,
} from './calc'
import type { FinanceState, Tx, TxType, Category, Credit } from '../lib/types'

const seed = () => createSeedState()

function tx(type: TxType, category: Category, amount: number, date = '2026-01-05', extra: Partial<Tx> = {}): Tx {
  return { id: `${type}-${category}-${amount}-${Math.random()}`, type, category, amount, date, time: '10:00', ...extra }
}

function mkState(over: Partial<FinanceState> = {}): FinanceState {
  return {
    version: 1,
    budget: 8000,
    savingsGoal: 20000,
    transactions: [],
    products: [],
    productCategories: [],
    stockAdjustments: [],
    partners: [],
    credits: [],
    bills: [],
    settings: { darkMode: false, elderMode: false, visibility: 'sales' },
    ...over,
  }
}

describe('seed 初始一致性（与 seedFinance.ts 逐项重算）', () => {
  it('今日销售额/成本/利润只含当天流水，不把全部流水算进今日', () => {
    const s = seed()
    const t = todayStats(s)
    // offset 0 的三笔：销售 640 + 450、支出 150
    expect(t.sales).toBe(1090)
    expect(t.cost).toBe(0)
    expect(t.expense).toBe(150)
    expect(t.profit).toBe(940)
  })

  it('全量分类合计正确', () => {
    const s = seed()
    expect(sumBy(s.transactions, ['sale'])).toBe(2945)
    expect(sumBy(s.transactions, ['purchase'])).toBe(7060)
    expect(sumBy(s.transactions, ['expense'])).toBe(1370)
    expect(sumBy(s.transactions, ['collection'])).toBe(500)
    expect(sumBy(s.transactions, ['repayment'])).toBe(500)
  })

  it('应收应付与赊账逐项一致', () => {
    const s = seed()
    expect(receivableTotal(s.credits)).toBe(656) // (936-500) + (420-200)
    expect(payableTotal(s.credits)).toBe(1460) // (1100-500) + 860
  })

  it('库存 = 累计进货 − 累计销售 + 盘点调整，逐商品核对', () => {
    const s = seed()
    expect(productInventory('p1', s)).toBe(18) // 进20 − 销2
    expect(productInventory('p4', s)).toBe(95) // 进100 − 销10 + 盘5
    expect(productInventory('p6', s)).toBe(20) // 进20 − 0
    expect(productInventory('p7', s)).toBe(-22) // 0 − 销20 − 盘2
    expect(productInventory('p2', s)).toBe(-2) // 0 − 销2（缺货）
    expect(productInventory('p5', s)).toBe(0)
  })

  it('销售分类占比排序正确', () => {
    const s = seed()
    const slices = categoryTotals(s.transactions, ['sale'])
    expect(slices[0]).toMatchObject({ category: 'paint', amount: 2260, count: 3 })
    expect(slices.map((x) => x.category)).toEqual(['paint', 'putty', 'aux', 'tool'])
  })

  it('商品销量排行按数量降序', () => {
    const s = seed()
    const top = topProducts(s.transactions)
    expect(top[0]).toMatchObject({ productId: 'p7', qty: 20 })
    expect(top[1]).toMatchObject({ productId: 'p4', qty: 10 })
  })
})

describe('选择器：期间统计 / 预算 / 应收应付', () => {
  it('periodStats 利润 = 销售 − 成本 − 支出', () => {
    const txs = [
      tx('sale', 'paint', 1000),
      tx('purchase', 'paint', 400),
      tx('expense', 'rent', 100),
    ]
    expect(periodStats(txs)).toEqual({ sales: 1000, cost: 400, expense: 100, profit: 500 })
  })

  it('预算剩余/占比/超支', () => {
    const s = mkState({
      budget: 1000,
      transactions: [tx('expense', 'rent', 300, todayIso())],
    })
    const info = budgetInfo(s)
    expect(info.usedPct).toBeCloseTo(0.3)
    expect(info.left).toBe(700)
    expect(info.over).toBe(false)
  })

  it('超支触发告警', () => {
    const s = mkState({
      budget: 100,
      transactions: [tx('expense', 'rent', 150, todayIso())],
    })
    const info = budgetInfo(s)
    expect(info.over).toBe(true)
    expect(info.left).toBe(-50)
  })

  it('openBalance 不为负', () => {
    const c: Credit = { id: 'c', partnerId: 'p', direction: 'receivable', amount: 100, settled: 150, date: '2026-01-01' }
    expect(openBalance(c)).toBe(0)
  })
})

describe('近 7 日柱状', () => {
  it('返回 7 根柱子且今日流水落在最后一根', () => {
    const txs = [tx('sale', 'paint', 100, todayIso())]
    const bars = last7Days(txs)
    expect(bars).toHaveLength(7)
    expect(bars[6].date).toBe(todayIso())
    expect(bars[6].sales).toBe(100)
  })
})

describe('价格可见性（硬规则）', () => {
  it('销售视角隐藏进价，管理视角全显', () => {
    expect(visiblePriceTypes('sales')).toEqual(['retail'])
    expect(visiblePriceTypes('management')).toEqual(['cost', 'retail'])
  })
})
