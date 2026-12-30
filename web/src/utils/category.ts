// 交易分类：销售/进货自动跟随第一个选中商品；费用类仍使用固定分类。
// 旧版本交易分类存的是英文键（paint/putty...），迁移/显示时统一转成中文名称。

export const FIXED_TX_CATEGORIES = ['油漆', '腻子粉', '辅料', '工具', '房租水电', '运费工资'] as const

export const FIXED_CATEGORY_COLORS: Record<string, string> = {
  油漆: '#059669',
  腻子粉: '#0EA5E9',
  辅料: '#F59E0B',
  工具: '#8B5CF6',
  房租水电: '#E11D48',
  运费工资: '#64748B',
}

const LEGACY_CATEGORY_MAP: Record<string, string> = {
  paint: '油漆',
  putty: '腻子粉',
  aux: '辅料',
  tool: '工具',
  rent: '房租水电',
  freight: '运费工资',
}

/** 把旧版英文分类键转成中文分类名；自定义分类原样返回。 */
export function normalizeCategory(category: string | undefined | null): string {
  if (!category) return ''
  return LEGACY_CATEGORY_MAP[category] ?? category
}

export function categoryLabel(category: string | undefined | null): string {
  return normalizeCategory(category) || '未分类'
}

/**
 * 返回一笔带商品明细的账目应使用的分类：第一个已选商品所在的分类。
 * 第 2 个及以后商品不改分类；跳过尚未选商品的空明细行。
 */
export function autoCategoryForItems(
  items: Array<{ productId?: string }>,
  products: Array<{ id: string; category: string }>,
): string {
  for (const item of items) {
    if (!item.productId) continue
    const product = products.find((p) => p.id === item.productId)
    const category = normalizeCategory(product?.category?.trim())
    if (category) return category
  }
  return ''
}
