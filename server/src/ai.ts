import { db } from './db';

const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';

export interface ParsedIntent {
  intent: 'sale' | 'purchase' | 'debt_payment' | 'unknown';
  slots: {
    product?: string | null;
    quantity?: number | null;
    unit_price?: number | null;
    payment_method?: string | null;
    customer?: string | null;
    supplier?: string | null;
    amount?: number | null;
    direction?: string | null;
    credit?: boolean | null;
  };
}

const SYSTEM = [
  '你是油漆店记账助手的意图解析器，把用户的话解析成 JSON。',
  'intent 只能是：sale(销售)、purchase(进货)、debt_payment(收款或还款)、unknown。',
  'slots（无法确定用 null）：',
  'product 商品名（尽量和列表一致）、quantity 数量、unit_price 单价(元)、',
  'payment_method 现金/微信/支付宝/银行卡/转账、customer 客户名、supplier 供应商名、',
  'amount 金额(元)、direction 收或还、credit 是否赊账(true/false)。',
  '只输出一个 JSON 对象，不要多余文字。',
].join('\n');

function getKey(): string {
  return process.env.DEEPSEEK_API_KEY || '';
}

// 只在用户「第一句自由说」时调用（判断意图 + 提取槽位），后续短回答走前端规则，省 token。
export async function parseIntent(text: string): Promise<ParsedIntent> {
  const key = getKey();
  if (!key) return { intent: 'unknown', slots: {} };

  const prods = await db.execute('SELECT name FROM products WHERE archived=0 ORDER BY name');
  const names = (prods.rows as any[]).map((r) => r.name).filter(Boolean);
  const parts = await db.execute('SELECT name FROM partners ORDER BY name');
  const pnames = (parts.rows as any[]).map((r) => r.name).filter(Boolean);

  const userMsg = [
    names.length ? `商品列表：${names.join('、')}` : '',
    pnames.length ? `客户/供应商：${pnames.join('、')}` : '',
    `用户说：${text}`,
  ]
    .filter(Boolean)
    .join('\n');

  const res = await fetch(DEEPSEEK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: userMsg },
      ],
      temperature: 0,
      max_tokens: 200,
      response_format: { type: 'json_object' },
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`DeepSeek(${res.status}): ${body.slice(0, 150)}`);
  }

  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = (data.choices?.[0]?.message?.content ?? '{}')
    .replace(/```json?/g, '')
    .replace(/```/g, '')
    .trim();
  let parsed: any;
  try {
    parsed = JSON.parse(content);
  } catch {
    return { intent: 'unknown', slots: {} };
  }
  const intent = ['sale', 'purchase', 'debt_payment'].includes(parsed.intent) ? parsed.intent : 'unknown';
  const slots = parsed.slots && typeof parsed.slots === 'object' ? parsed.slots : parsed;
  return { intent, slots: (slots || {}) as ParsedIntent['slots'] };
}
