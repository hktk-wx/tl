// 预置示例数据 —— 首次加载时写入 localStorage；后续改动以 localStorage 为准。
import type { FinanceState, PriceType, Product, Tx } from '../lib/types'

let seq = 0
const uid = (p: string) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`

function pad(n: number) {
  return n < 10 ? `0${n}` : `${n}`
}
function dayOffset(offset: number) {
  const d = new Date()
  d.setDate(d.getDate() - offset)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
function time(h: number, m: number) {
  return `${pad(h)}:${pad(m)}`
}

const priceOf = (cost: number, retail: number): Product['prices'] => ({ cost, retail })

const hist = (type: PriceType, from: number, to: number, daysAgo: number) => ({
  type,
  from,
  to,
  date: dayOffset(daysAgo),
})

export function createSeedState(): FinanceState {
  const products: Product[] = [
    {
      id: 'p1', name: '立邦净味120', brand: '立邦', category: '油漆', spec: '5L/桶', unit: '桶',
      colorCode: '净味白', note: '内墙乳胶漆，快干低味', active: true,
      prices: priceOf(168, 320), lowStock: 10,
      priceHistory: [hist('retail', 300, 320, 40), hist('cost', 158, 168, 90)],
    },
    {
      id: 'p2', name: '立邦竹炭抗甲醛', brand: '立邦', category: '油漆', spec: '5L/桶', unit: '桶',
      colorCode: '竹炭白', note: '竹炭净味，抗甲醛', active: true,
      prices: priceOf(260, 468), lowStock: 5,
      priceHistory: [hist('retail', 450, 468, 60)],
    },
    {
      id: 'p3', name: '多乐士家丽安', brand: '多乐士', category: '油漆', spec: '5L/桶', unit: '桶',
      colorCode: '哑光白', note: '性价比款', active: true,
      prices: priceOf(120, 228), lowStock: 8,
      priceHistory: [],
    },
    {
      id: 'p4', name: '三棵树腻子粉', brand: '三棵树', category: '腻子粉', spec: '20kg/袋', unit: '袋',
      colorCode: '白', note: '内墙腻子', active: true,
      prices: priceOf(26, 45), lowStock: 30,
      priceHistory: [],
    },
    {
      id: 'p5', name: '立邦快干腻子粉', brand: '立邦', category: '腻子粉', spec: '20kg/袋', unit: '袋',
      colorCode: '白', note: '快干型', active: true,
      prices: priceOf(32, 55), lowStock: 20,
      priceHistory: [],
    },
    {
      id: 'p6', name: '汉高百得白乳胶', brand: '汉高', category: '辅料', spec: '3.5kg/桶', unit: '桶',
      colorCode: '白', note: '木工粘接', active: true,
      prices: priceOf(55, 98), lowStock: 12,
      priceHistory: [hist('cost', 52, 55, 120)],
    },
    {
      id: 'p7', name: '美纹纸胶带', brand: '得力', category: '辅料', spec: '20mm×50m/卷', unit: '卷',
      colorCode: '米黄', note: '油漆分色遮蔽', active: true,
      prices: priceOf(3, 8), lowStock: 50,
      priceHistory: [],
    },
    {
      id: 'p8', name: '羊毛滚筒刷', brand: '克里斯汀', category: '工具', spec: '9寸/把', unit: '把',
      colorCode: '灰', note: '短毛滚筒', active: true,
      prices: priceOf(6, 15), lowStock: 20,
      priceHistory: [],
    },
  ]

  const tx = (
    type: Tx['type'], category: Tx['category'], amount: number, offset: number, h: number, m: number,
    extra: Partial<Tx> = {},
  ): Tx => ({
    id: uid('tx'), type, category, amount, date: dayOffset(offset), time: time(h, m), ...extra,
  })

  const transactions: Tx[] = [
    tx('sale', 'paint', 640, 0, 9, 12, { productId: 'p1', productName: '立邦净味120', qty: 2, unitPrice: 320, paymentMethod: 'wechat' }),
    tx('sale', 'putty', 450, 0, 10, 40, { productId: 'p4', productName: '三棵树腻子粉', qty: 10, unitPrice: 45, paymentMethod: 'cash' }),
    tx('expense', 'freight', 150, 0, 14, 5, { note: '送货油费', paymentMethod: 'cash' }),
    tx('sale', 'paint', 684, 1, 15, 30, { productId: 'p3', productName: '多乐士家丽安', qty: 3, unitPrice: 228, paymentMethod: 'alipay' }),
    tx('purchase', 'putty', 2600, 1, 8, 20, { productId: 'p4', productName: '三棵树腻子粉', qty: 100, unitPrice: 26, paymentMethod: 'transfer', partnerName: '三棵树批发部', partnerId: 's2' }),
    tx('sale', 'paint', 936, 2, 11, 5, { productId: 'p2', productName: '立邦竹炭抗甲醛', qty: 2, unitPrice: 468, paymentMethod: 'card', partnerName: '张师傅', partnerId: 'c1', isCredit: true }),
    tx('expense', 'rent', 420, 3, 16, 0, { note: '水电费', paymentMethod: 'wechat' }),
    tx('sale', 'tool', 75, 3, 13, 20, { productId: 'p8', productName: '羊毛滚筒刷', qty: 5, unitPrice: 15, paymentMethod: 'cash' }),
    tx('collection', 'paint', 500, 1, 10, 0, { partnerName: '张师傅', partnerId: 'c1', paymentMethod: 'wechat', note: '回款' }),
    tx('purchase', 'paint', 3360, 5, 9, 30, { productId: 'p1', productName: '立邦净味120', qty: 20, unitPrice: 168, paymentMethod: 'transfer', partnerName: '立邦惠州经销商', partnerId: 's1' }),
    tx('sale', 'aux', 160, 5, 15, 10, { productId: 'p7', productName: '美纹纸胶带', qty: 20, unitPrice: 8, paymentMethod: 'wechat' }),
    tx('expense', 'freight', 800, 6, 18, 0, { note: '临时工工资', paymentMethod: 'cash' }),
    tx('purchase', 'aux', 1100, 8, 10, 30, { productId: 'p6', productName: '汉高百得白乳胶', qty: 20, unitPrice: 55, paymentMethod: 'transfer', partnerName: '立邦惠州经销商', partnerId: 's1', isCredit: true }),
    tx('repayment', 'paint', 500, 7, 11, 0, { partnerName: '立邦惠州经销商', partnerId: 's1', paymentMethod: 'transfer', note: '还款' }),
  ]

  // 关联赊账与来源交易（历史期初欠款 c2/s2 无来源交易，保持无 txId）
  const creditSaleTx = transactions.find((t) => t.partnerId === 'c1' && t.isCredit)
  const creditPurchaseTx = transactions.find((t) => t.partnerId === 's1' && t.isCredit)

  return {
    version: 1,
    budget: 8000,
    savingsGoal: 20000,
    transactions,
    products,
    productCategories: ['油漆', '腻子粉', '辅料', '工具'],
    stockAdjustments: [
      { id: uid('adj'), productId: 'p4', qty: 5, reason: '仓库盘点盘盈', date: dayOffset(6) },
      { id: uid('adj'), productId: 'p7', qty: -2, reason: '破损报废', date: dayOffset(8) },
    ],
    partners: [
      { id: 'c1', name: '张师傅', type: 'customer', phone: '138 2345 6789', address: '惠城区水口街道' },
      { id: 'c2', name: '李老板', type: 'customer', phone: '139 8765 4321', address: '惠阳区淡水镇' },
      { id: 'c3', name: '王装修公司', type: 'customer', phone: '0752-6677889', address: '麦地路 12 号' },
      { id: 's1', name: '立邦惠州经销商', type: 'supplier', phone: '0752-8899001', address: '江北建材市场' },
      { id: 's2', name: '三棵树批发部', type: 'supplier', phone: '0752-8899002', address: '河南岸建材城' },
      { id: 's3', name: '建材市场五金', type: 'supplier', phone: '0752-8899003', address: '东平市场' },
    ],
    credits: [
      { id: uid('cr'), partnerId: 'c1', direction: 'receivable', amount: 936, settled: 500, date: dayOffset(2), note: '竹炭抗甲醛赊账', txId: creditSaleTx?.id },
      { id: uid('cr'), partnerId: 'c2', direction: 'receivable', amount: 420, settled: 200, date: dayOffset(12), note: '家丽安赊账' },
      { id: uid('cr'), partnerId: 's1', direction: 'payable', amount: 1100, settled: 500, date: dayOffset(8), note: '白乳胶进货欠款', txId: creditPurchaseTx?.id },
      { id: uid('cr'), partnerId: 's2', direction: 'payable', amount: 860, settled: 0, date: dayOffset(15), note: '腻子粉进货欠款' },
    ],
    bills: [
      { id: uid('bill'), name: '店面房租', amount: 3000, dueDay: '每月 1 日', paid: true, category: 'rent' },
      { id: uid('bill'), name: '水电费', amount: 420, dueDay: '每月 10 日', paid: false, category: 'rent' },
      { id: uid('bill'), name: '宽带电话', amount: 120, dueDay: '每月 5 日', paid: false, category: 'rent' },
      { id: uid('bill'), name: '云备份', amount: 38, dueDay: '每月 1 日', paid: true, category: 'rent' },
    ],
    settings: { darkMode: false, elderMode: false, visibility: 'sales', deleteMode: false },
  }
}
