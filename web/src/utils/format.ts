import { content } from '../content'

// 金额：整数不带小数，非整数保留 2 位。
export function fmtMoney(n: number, symbol: string = content.currency): string {
  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(n)
  const rounded = Math.round(abs * 100) / 100
  const fixed = Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(2)
  const [int, dec] = fixed.split('.')
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${sign}${symbol}${grouped}${dec ? `.${dec}` : ''}`
}

export function fmtNum(n: number): string {
  return `${n}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

export function fmtPercent(n: number): string {
  return `${Math.round(n * 100)}%`
}

export function fmtDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

export function fmtDateShort(iso: string): string {
  const d = new Date(`${iso}T00:00:00`)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

// 今日/昨日/日期 的友好展示
export function friendlyDate(iso: string): string {
  const today = new Date()
  const d = new Date(`${iso}T00:00:00`)
  const diff = Math.round((today.getTime() - d.getTime()) / 86400000)
  if (diff === 0) return '今天'
  if (diff === 1) return '昨天'
  return fmtDate(iso)
}

// 人民币大写
const CN_DIGITS = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖']
const CN_INT_UNITS = ['', '拾', '佰', '仟']
const CN_BIG_UNITS = ['', '万', '亿', '兆']

function intToCn(num: string): string {
  const n = num.replace(/^0+/, '') || '0'
  if (n === '0') return '零'
  const groups: string[] = []
  for (let i = n.length; i > 0; i -= 4) groups.unshift(n.slice(Math.max(0, i - 4), i))
  let result = ''
  let zeroPending = false
  for (let g = 0; g < groups.length; g++) {
    const group = groups[g]
    const unit = CN_BIG_UNITS[groups.length - 1 - g] ?? ''
    let groupStr = ''
    let groupZero = false
    for (let i = 0; i < group.length; i++) {
      const digit = Number(group[i])
      const pos = group.length - 1 - i
      if (digit === 0) {
        groupZero = true
      } else {
        if (groupZero || zeroPending) {
          groupStr += '零'
          groupZero = false
          zeroPending = false
        }
        groupStr += CN_DIGITS[digit] + CN_INT_UNITS[pos]
      }
    }
    // 组间零处理
    if (groupStr === '') {
      if (result !== '' && unit !== '' && groups[g] !== '0000') zeroPending = true
    } else {
      if (result !== '' && (zeroPending || /^0/.test(group))) groupStr = '零' + groupStr
      groupStr += unit
      result += groupStr
      zeroPending = false
    }
  }
  return result.replace(/零+/g, '零').replace(/零$/, '')
}

export function toChineseUpper(n: number): string {
  const neg = n < 0
  const abs = Math.abs(n)
  const fixed = (Math.round(abs * 100) / 100).toFixed(2)
  const [intPart, decPart] = fixed.split('.')
  const intCn = intToCn(intPart)
  const jiao = Number(decPart[0])
  const fen = Number(decPart[1])
  let result = intCn + '元'
  if (jiao === 0 && fen === 0) result += '整'
  else if (jiao !== 0 && fen === 0) result += CN_DIGITS[jiao] + '角整'
  else if (jiao === 0 && fen !== 0) result += '零' + CN_DIGITS[fen] + '分'
  else result += CN_DIGITS[jiao] + '角' + CN_DIGITS[fen] + '分'
  return (neg ? '负' : '') + result
}

// 单号：YYYYMMDD-序号
export function makeDocNo(dateIso: string, seqNo: number): string {
  const iso = /^\d{8}$/.test(dateIso) ? `${dateIso.slice(0, 4)}-${dateIso.slice(4, 6)}-${dateIso.slice(6, 8)}` : dateIso
  const d = new Date(`${iso}T00:00:00`)
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  return `${ymd}-${String(seqNo).padStart(3, '0')}`
}
