// 通用工具与常量

// 金额统一用「分」（整数）存储与传输，避免浮点误差。
export type Fen = number;

export function now(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function today(): string {
  return now().slice(0, 10);
}

// 输入金额约定为「元」（十进制数或字符串，如 "268.00"），内部统一转成「分」（整数）存储。
export function toFen(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export const TYPE_NAMES: Record<string, string> = {
  sale: '销售',
  purchase: '进货',
  expense: '支出',
  income: '其他收入',
};

export const PRICE_TYPES: Record<string, string> = {
  cost: '进价',
  retail: '零售价',
  wholesale: '批发价',
  member: '熟客价',
};

export const PAYMENT_METHODS: Record<string, string> = {
  cash: '现金',
  wechat: '微信',
  alipay: '支付宝',
  card: '银行卡',
  transfer: '转账',
};
