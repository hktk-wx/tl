// 数据适配层 —— 当前使用 localStorage；预留 Fastify + SQLite + SSE 后端同接口替换。
import { createSeedState } from '../data/seedFinance'
import type { FinanceState } from './types'
import { normalizeProductBarcodes } from '../utils/barcode'
import { normalizeCategory } from '../utils/category'

export const STORAGE_KEY = 'qingqi-ledger-v1'

// 旧版本商品分类使用英文键，现改为用户可自定义的中文分类名。
const LEGACY_PRODUCT_CAT: Record<string, string> = {
  paint: '油漆',
  putty: '腻子粉',
  aux: '辅料',
  tool: '工具',
  rent: '房租水电',
  freight: '运费工资',
}

function migrate(state: FinanceState): FinanceState {
  state.settings = { ...state.settings, deleteMode: !!state.settings?.deleteMode }
  if (!Array.isArray(state.productCategories) || state.productCategories.length === 0) {
    state.productCategories = ['油漆', '腻子粉', '辅料', '工具']
  }
  for (const p of state.products) {
    if (p.category && LEGACY_PRODUCT_CAT[p.category]) p.category = LEGACY_PRODUCT_CAT[p.category]
    if (p.category && !state.productCategories.includes(p.category)) state.productCategories.push(p.category)
    // 价格体系已简化为「进价 + 零售价」，清理旧数据中的批发价/熟客价及其历史记录。
    const legacyPrices = (p.prices ?? {}) as Record<string, number | undefined>
    p.prices = { cost: legacyPrices.cost ?? 0, retail: legacyPrices.retail ?? 0 }
    p.priceHistory = (p.priceHistory ?? []).filter((h) => h.type === 'cost' || h.type === 'retail')
  }
  normalizeProductBarcodes(state.products)
  // 交易分类改用中文名：旧数据的英文分类键统一迁移，新账目自动跟随商品分类。
  for (const t of state.transactions) {
    if (t.category) t.category = normalizeCategory(t.category)
  }
  return state
}

export interface DataAdapter {
  load(): FinanceState
  save(state: FinanceState): void
  // 未来后端同步：subscribe(SSE) / push(mutations)
}

const localStorageAdapter: DataAdapter = {
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return migrate(createSeedState())
      const parsed = JSON.parse(raw) as FinanceState
      if (!parsed || parsed.version !== 1) return migrate(createSeedState())
      return migrate(parsed)
    } catch {
      return migrate(createSeedState())
    }
  },
  save(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      /* 隐私模式/配额满时静默忽略 */
    }
  },
}

export const api: DataAdapter = localStorageAdapter

// 供 main.tsx 首屏渲染前预读深色模式，避免闪白/闪黑。
export function loadInitialDark(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return !!(JSON.parse(raw) as FinanceState).settings?.darkMode
  } catch {
    /* ignore */
  }
  return false
}
