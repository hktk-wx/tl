import { describe, it, expect } from 'vitest'
import { fmtMoney, fmtNum, fmtPercent, toChineseUpper, makeDocNo, fmtDate } from './format'

describe('金额格式化（避免浮点误差）', () => {
  it('整数金额不带小数', () => {
    expect(fmtMoney(1234)).toBe('¥1,234')
    expect(fmtMoney(0)).toBe('¥0')
  })

  it('非整数保留 2 位并千分位', () => {
    expect(fmtMoney(1234.5)).toBe('¥1,234.50')
    expect(fmtMoney(1234567.89)).toBe('¥1,234,567.89')
  })

  it('浮点误差被抹平', () => {
    expect(fmtMoney(0.1 + 0.2)).toBe('¥0.30')
  })

  it('负数带负号', () => {
    expect(fmtMoney(-50)).toBe('-¥50')
  })

  it('自定义货币符号', () => {
    expect(fmtMoney(100, '¥')).toBe('¥100')
  })
})

describe('数字与百分比', () => {
  it('fmtNum 千分位', () => {
    expect(fmtNum(1234567)).toBe('1,234,567')
  })
  it('fmtPercent 四舍五入为整数百分比', () => {
    expect(fmtPercent(0.5)).toBe('50%')
    expect(fmtPercent(0.333)).toBe('33%')
  })
})

describe('人民币大写', () => {
  it('整元', () => {
    expect(toChineseUpper(320)).toBe('叁佰贰拾元整')
  })
  it('角分', () => {
    expect(toChineseUpper(1234.56)).toBe('壹仟贰佰叁拾肆元伍角陆分')
  })
  it('零', () => {
    expect(toChineseUpper(0)).toBe('零元整')
  })
  it('十以内的进位', () => {
    expect(toChineseUpper(10)).toBe('壹拾元整')
  })
})

describe('单号与日期', () => {
  it('makeDocNo YYYYMMDD-三位序号', () => {
    expect(makeDocNo('2026-12-29', 7)).toBe('20261229-007')
    expect(makeDocNo('2026-01-05', 123)).toBe('20260105-123')
  })
  it('fmtDate 中文月日', () => {
    expect(fmtDate('2026-12-29')).toBe('12月29日')
  })
})
