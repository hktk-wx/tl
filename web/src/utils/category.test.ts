import { describe, expect, it } from 'vitest'
import { autoCategoryForItems, categoryLabel, normalizeCategory } from './category'

const products = [
  { id: 'p1', category: '油漆' },
  { id: 'p2', category: '腻子粉' },
  { id: 'p3', category: '防水' },
]

describe('交易分类自动跟随第一个商品', () => {
  it('空白明细行不影响，取第一个已选商品的分类', () => {
    expect(autoCategoryForItems([{ productId: '' }, { productId: 'p2' }, { productId: 'p1' }], products)).toBe('腻子粉')
  })

  it('混选不同分类时始终按第一个商品，不被后面的商品改掉', () => {
    expect(autoCategoryForItems([{ productId: 'p1' }, { productId: 'p2' }], products)).toBe('油漆')
  })

  it('支持用户自己新建的商品分类', () => {
    expect(autoCategoryForItems([{ productId: 'p3' }], products)).toBe('防水')
  })

  it('旧版英文分类键迁移成中文名', () => {
    expect(normalizeCategory('paint')).toBe('油漆')
    expect(normalizeCategory('rent')).toBe('房租水电')
    expect(normalizeCategory('防水')).toBe('防水')
    expect(categoryLabel('putty')).toBe('腻子粉')
  })
})
