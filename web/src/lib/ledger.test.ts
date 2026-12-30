import { describe, it, expect } from 'vitest'
import {
  addTx,
  updateTx,
  deleteTx,
  addProduct,
  saveProductPrices,
  settleCredit,
  addAdjustment,
  addPartner,
  addCredit,
  settlePartnerDebts,
  deleteAdjustment,
  deleteCredit,
  deletePartner,
  deleteProduct,
  toggleBill,
  updateSettings,
} from './ledger'
import type { FinanceState } from './types'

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

const customer = { id: 'c1', name: '张师傅', type: 'customer' as const }

describe('交易 CRUD 联动', () => {
  it('现金销售不生成欠款', () => {
    const s = mkState({ partners: [customer] })
    addTx(s, { type: 'sale', category: 'paint', amount: 320, date: '2026-01-02', time: '10:00', partnerId: 'c1', partnerName: '张师傅' })
    expect(s.transactions).toHaveLength(1)
    expect(s.credits).toHaveLength(0)
  })

  it('赊账销售自动生成应收（txId 关联）', () => {
    const s = mkState({ partners: [customer] })
    const t = addTx(s, { type: 'sale', category: 'paint', amount: 936, date: '2026-01-02', time: '10:00', partnerId: 'c1', partnerName: '张师傅', isCredit: true })
    expect(s.credits).toHaveLength(1)
    expect(s.credits[0]).toMatchObject({ partnerId: 'c1', direction: 'receivable', amount: 936, settled: 0, txId: t.id })
  })

  it('赊购自动生成应付', () => {
    const s = mkState({ partners: [{ id: 's1', name: '经销商', type: 'supplier' }] })
    addTx(s, { type: 'purchase', category: 'paint', amount: 1100, date: '2026-01-02', time: '10:00', partnerId: 's1', partnerName: '经销商', isCredit: true })
    expect(s.credits[0]).toMatchObject({ direction: 'payable', amount: 1100 })
  })

  it('收款自动冲销应收', () => {
    const s = mkState({
      partners: [customer],
      credits: [{ id: 'cr1', partnerId: 'c1', direction: 'receivable', amount: 936, settled: 0, date: '2026-01-01' }],
    })
    addTx(s, { type: 'collection', category: 'paint', amount: 500, date: '2026-01-03', time: '10:00', partnerId: 'c1', partnerName: '张师傅', paymentMethod: 'wechat' })
    expect(s.credits[0].settled).toBe(500)
  })

  it('编辑赊账改为现金：移除关联欠款，不残留旧欠款', () => {
    const s = mkState({ partners: [customer] })
    const t = addTx(s, { type: 'sale', category: 'paint', amount: 936, date: '2026-01-02', time: '10:00', partnerId: 'c1', isCredit: true })
    expect(s.credits).toHaveLength(1)
    updateTx(s, t.id, { isCredit: false })
    expect(s.credits).toHaveLength(0)
  })

  it('编辑现金销售改为赊账：生成应收', () => {
    const s = mkState({ partners: [customer] })
    const t = addTx(s, { type: 'sale', category: 'paint', amount: 320, date: '2026-01-02', time: '10:00', partnerId: 'c1', partnerName: '张师傅' })
    expect(s.credits).toHaveLength(0)
    updateTx(s, t.id, { isCredit: true })
    expect(s.credits).toHaveLength(1)
    expect(s.credits[0]).toMatchObject({ direction: 'receivable', amount: 320, txId: t.id })
  })

  it('编辑赊账金额：关联欠款金额同步、已核销额被钳制', () => {
    const s = mkState({ partners: [customer] })
    const t = addTx(s, { type: 'sale', category: 'paint', amount: 936, date: '2026-01-02', time: '10:00', partnerId: 'c1', isCredit: true })
    settleCredit(s, s.credits[0].id, 500)
    updateTx(s, t.id, { amount: 400 })
    expect(s.credits[0].amount).toBe(400)
    expect(s.credits[0].settled).toBe(400) // 钳制到不超过新金额
  })

  it('删除交易不留孤儿', () => {
    const s = mkState()
    const t = addTx(s, { type: 'expense', category: 'rent', amount: 100, date: '2026-01-01', time: '10:00' })
    expect(s.transactions).toHaveLength(1)
    deleteTx(s, t.id)
    expect(s.transactions).toHaveLength(0)
  })
})

describe('欠款核销', () => {
  it('部分核销 → 结清 → 超额被拦截，永不超额', () => {
    const s = mkState({
      partners: [customer],
      credits: [{ id: 'cr1', partnerId: 'c1', direction: 'receivable', amount: 1000, settled: 0, date: '2026-01-01' }],
    })
    expect(settleCredit(s, 'cr1', 400)).toBe(400)
    expect(s.credits[0].settled).toBe(400)
    expect(settleCredit(s, 'cr1', 1000)).toBe(600) // 只核销剩余 600
    expect(s.credits[0].settled).toBe(1000)
    expect(settleCredit(s, 'cr1', 10)).toBe(0) // 已结清
    expect(s.credits[0].settled).toBe(1000)
    // 核销会生成对应流水
    expect(s.transactions.filter((t) => t.type === 'collection')).toHaveLength(2)
  })

  it('同一个人多笔欠款：合并收款从最早一笔开始核销，只生成一条流水', () => {
    const s = mkState({
      partners: [customer],
      credits: [
        { id: 'cr_new', partnerId: 'c1', direction: 'receivable', amount: 320, settled: 0, date: '2026-12-30' },
        { id: 'cr_old', partnerId: 'c1', direction: 'receivable', amount: 200, settled: 0, date: '2026-12-28' },
      ],
    })
    expect(settlePartnerDebts(s, 'c1', 'receivable', 260)).toBe(260)
    expect(s.credits.find((c) => c.id === 'cr_old')?.settled).toBe(200)
    expect(s.credits.find((c) => c.id === 'cr_new')?.settled).toBe(60)
    const collections = s.transactions.filter((t) => t.type === 'collection')
    expect(collections).toHaveLength(1)
    expect(collections[0].amount).toBe(260)
    expect(collections[0].settleAlloc).toEqual([
      { creditId: 'cr_old', amount: 200 },
      { creditId: 'cr_new', amount: 60 },
    ])
  })

  it('合并收款：应收与应付互不抵扣，超过总欠款只收实际未结额', () => {
    const s = mkState({
      partners: [customer],
      credits: [
        { id: 'cr_recv', partnerId: 'c1', direction: 'receivable', amount: 200, settled: 0, date: '2026-12-28' },
        { id: 'cr_pay', partnerId: 'c1', direction: 'payable', amount: 300, settled: 0, date: '2026-12-27' },
      ],
    })
    expect(settlePartnerDebts(s, 'c1', 'receivable', 500)).toBe(200)
    expect(s.credits.find((c) => c.id === 'cr_recv')?.settled).toBe(200)
    expect(s.credits.find((c) => c.id === 'cr_pay')?.settled).toBe(0)
    expect(s.transactions).toHaveLength(1)
    expect(s.transactions[0]).toMatchObject({
      type: 'collection',
      amount: 200,
      settleAlloc: [{ creditId: 'cr_recv', amount: 200 }],
    })
  })

  it('普通收款流水也按最早欠款日期顺序核销', () => {
    const s = mkState({
      partners: [customer],
      credits: [
        { id: 'cr_new', partnerId: 'c1', direction: 'receivable', amount: 320, settled: 0, date: '2026-12-30' },
        { id: 'cr_old', partnerId: 'c1', direction: 'receivable', amount: 200, settled: 0, date: '2026-12-28' },
      ],
    })
    addTx(s, { type: 'collection', category: 'paint', amount: 220, date: '2026-12-31', time: '10:00', partnerId: 'c1' })
    expect(s.credits.find((c) => c.id === 'cr_old')?.settled).toBe(200)
    expect(s.credits.find((c) => c.id === 'cr_new')?.settled).toBe(20)
    expect(s.transactions[0].settleAlloc).toEqual([
      { creditId: 'cr_old', amount: 200 },
      { creditId: 'cr_new', amount: 20 },
    ])
  })
})

describe('删除模式的数据回滚', () => {
  it('删除收款流水会回滚核销掉的欠款', () => {
    const s = mkState({
      partners: [customer],
      credits: [{ id: 'cr1', partnerId: 'c1', direction: 'receivable', amount: 1000, settled: 0, date: '2026-01-01' }],
    })
    const pay = addTx(s, { type: 'collection', category: 'paint', amount: 300, date: '2026-01-02', time: '10:00', partnerId: 'c1' })
    expect(s.credits[0].settled).toBe(300)
    deleteTx(s, pay.id)
    expect(s.credits[0].settled).toBe(0)
  })

  it('删除赊账销售流水会同时删除关联欠款，并保留其他欠款的核销', () => {
    const s = mkState({
      partners: [customer],
      credits: [{ id: 'old', partnerId: 'c1', direction: 'receivable', amount: 500, settled: 100, date: '2026-01-01' }],
    })
    const t = addTx(s, { type: 'sale', category: 'paint', amount: 936, date: '2026-01-02', time: '10:00', partnerId: 'c1', isCredit: true })
    expect(s.credits).toHaveLength(2)
    deleteTx(s, t.id)
    expect(s.credits.map((c) => c.id)).toEqual(['old'])
  })

  it('删除商品会清理该商品的盘点记录，历史流水保留', () => {
    const s = mkState()
    const p = addProduct(s, { name: '测试商品', brand: '', category: '油漆', spec: '5', unit: '桶', active: true, prices: { cost: 1, retail: 2 }, lowStock: 0 })
    addAdjustment(s, { productId: p.id, qty: 5, reason: '盘盈', date: '2026-01-01' })
    addTx(s, { type: 'expense', category: 'rent', amount: 100, date: '2026-01-01', time: '10:00', note: '保留流水' })
    expect(deleteProduct(s, p.id)).toBe(true)
    expect(s.products).toHaveLength(0)
    expect(s.stockAdjustments).toHaveLength(0)
    expect(s.transactions).toHaveLength(1)
  })

  it('删除往来单位会同时清理它的欠款记录', () => {
    const s = mkState()
    const p = addPartner(s, { name: '李老板', type: 'customer', phone: '139' })
    addCredit(s, { partnerId: p.id, direction: 'receivable', amount: 300, settled: 0, date: '2026-01-01' })
    expect(deletePartner(s, p.id)).toBe(true)
    expect(s.partners).toHaveLength(0)
    expect(s.credits).toHaveLength(0)
  })

  it('删除欠款记录会清除来源流水的赊账标记，删除盘点记录可单独生效', () => {
    const s = mkState({ partners: [customer] })
    const t = addTx(s, { type: 'sale', category: 'paint', amount: 500, date: '2026-01-02', time: '10:00', partnerId: 'c1', isCredit: true })
    const cid = s.credits[0].id
    expect(deleteCredit(s, cid)).toBe(true)
    expect(s.credits).toHaveLength(0)
    expect(s.transactions.find((x) => x.id === t.id)?.isCredit).toBe(false)
    addAdjustment(s, { productId: 'p1', qty: -2, reason: '破损', date: '2026-01-03' })
    const aid = s.stockAdjustments[0].id
    expect(deleteAdjustment(s, aid)).toBe(true)
    expect(s.stockAdjustments).toHaveLength(0)
  })
})

describe('多价格与调价历史', () => {
  it('改价追加历史、不覆盖旧记录、记录生效日期', () => {
    const s = mkState({
      products: [{
        id: 'p1', name: '漆', brand: '', category: '油漆', spec: '', unit: '桶', active: true,
        prices: { cost: 10, retail: 20 },
        priceHistory: [{ type: 'retail', from: 15, to: 20, date: '2026-01-01' }],
        lowStock: 5,
      }],
    })
    const changes = saveProductPrices(s, 'p1', { cost: 10, retail: 22 })
    expect(changes).toHaveLength(1)
    expect(changes[0]).toMatchObject({ type: 'retail', from: 20, to: 22 })
    expect(s.products[0].priceHistory).toHaveLength(2)
    expect(s.products[0].priceHistory[0].type).toBe('retail')
    expect(s.products[0].prices.retail).toBe(22)
  })
})

describe('商品 / 盘点 / 往来 / 账单 / 设置', () => {
  it('新增商品带空调价历史', () => {
    const s = mkState()
    addProduct(s, { name: 'x', brand: '', category: '油漆', spec: '', unit: '', active: true, prices: { cost: 1, retail: 2 }, lowStock: 0 })
    expect(s.products[0].priceHistory).toEqual([])
  })

  it('盘点调整正负生效', () => {
    const s = mkState()
    addAdjustment(s, { productId: 'p1', qty: 5, reason: '盘盈', date: '2026-01-01' })
    addAdjustment(s, { productId: 'p1', qty: -2, reason: '破损', date: '2026-01-01' })
    expect(s.stockAdjustments.map((a) => a.qty)).toEqual([5, -2])
  })

  it('新增往来与欠款', () => {
    const s = mkState()
    const p = addPartner(s, { name: '李老板', type: 'customer', phone: '139' })
    addCredit(s, { partnerId: p.id, direction: 'receivable', amount: 300, settled: 0, date: '2026-01-01' })
    expect(s.partners).toHaveLength(1)
    expect(s.credits[0].amount).toBe(300)
  })

  it('周期账单标记已付可切换', () => {
    const s = mkState({ bills: [{ id: 'b1', name: '房租', amount: 3000, dueDay: '每月 1 日', paid: false, category: 'rent' }] })
    toggleBill(s, 'b1')
    expect(s.bills[0].paid).toBe(true)
    toggleBill(s, 'b1')
    expect(s.bills[0].paid).toBe(false)
  })

  it('设置合并更新', () => {
    const s = mkState()
    updateSettings(s, { darkMode: true, visibility: 'management' })
    expect(s.settings).toMatchObject({ darkMode: true, visibility: 'management', elderMode: false })
  })
})
