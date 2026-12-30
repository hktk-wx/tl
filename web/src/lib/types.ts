// 数据模型 —— 全部本地持久化，预留后端同步适配层（见 ../lib/api.ts）

export type TxType = 'sale' | 'purchase' | 'expense' | 'collection' | 'repayment'
export type Category = 'paint' | 'putty' | 'aux' | 'tool' | 'rent' | 'freight'
export type PaymentMethod = 'cash' | 'wechat' | 'alipay' | 'card' | 'transfer'
export type PriceType = 'cost' | 'retail'
export type Visibility = 'sales' | 'management'
export type PartnerType = 'customer' | 'supplier'

export interface PriceChange {
  type: PriceType
  from: number
  to: number
  date: string // YYYY-MM-DD
}

export interface Product {
  id: string
  name: string
  brand: string
  category: string
  spec: string
  unit: string
  colorCode?: string
  barcode?: string
  note?: string
  active: boolean
  prices: Record<PriceType, number>
  priceHistory: PriceChange[]
  lowStock: number // 低库存阈值
}

export interface StockAdjustment {
  id: string
  productId: string
  qty: number // 盘盈为正、盘亏为负
  reason: string
  date: string
}

export interface Partner {
  id: string
  name: string
  type: PartnerType
  phone?: string
  address?: string
}

export interface Credit {
  id: string
  partnerId: string
  direction: 'receivable' | 'payable' // 应收(谁欠我) / 应付(我欠谁)
  amount: number // 原始欠款额
  settled: number // 已核销额
  date: string
  note?: string
  txId?: string // 关联的赊账交易（运行时自动生成；种子手工欠款无此字段）
}

// 一笔交易中的一项商品（一笔销售/进货可包含多种商品）
export interface TxItem {
  productId?: string
  productName?: string
  qty?: number
  unitPrice?: number
  amount: number
}

export interface Tx {
  id: string
  type: TxType
  /** 销售/进货自动取第一个商品的分类（可为自定义分类）；费用类为固定分类名 */
  category: string
  amount: number // 正数
  date: string // YYYY-MM-DD
  time: string // HH:mm
  productId?: string // 兼容旧数据：单商品时的首个商品
  productName?: string // 商品名（多商品时为全部商品名拼接）
  qty?: number
  unitPrice?: number
  items?: TxItem[] // 多商品明细
  paymentMethod?: PaymentMethod
  partnerId?: string
  partnerName?: string
  isCredit?: boolean // 赊账销售 / 赊购欠款
  note?: string
  /** 收款/还款流水实际核销到各笔欠款的明细（用于删除时精确回滚）。 */
  settleAlloc?: Array<{ creditId: string; amount: number }>
}

export interface Bill {
  id: string
  name: string
  amount: number
  dueDay: string // 展示用到期说明，如「每月 1 日」
  paid: boolean
  category: Category
}

export interface Settings {
  darkMode: boolean
  elderMode: boolean // 大字/老人模式
  visibility: Visibility
  deleteMode?: boolean // 删除模式：默认关闭，开启后才显示各处的删除按钮
}

export type TxInput = Omit<Tx, 'id'>
export type ProductInput = Omit<Product, 'id' | 'priceHistory'>

export interface FinanceState {
  version: number
  budget: number // 月度经营支出预算（元）
  savingsGoal: number // 重点经营目标金额（元）
  transactions: Tx[]
  products: Product[]
  productCategories: string[]
  stockAdjustments: StockAdjustment[]
  partners: Partner[]
  credits: Credit[]
  bills: Bill[]
  settings: Settings
}
