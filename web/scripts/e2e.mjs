// 端到端测试：通过前端代理(5173)走完整业务流，验证前后端契约。
const BASE = 'http://127.0.0.1:5173'
let token = ''

async function api(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  return { status: res.status, data }
}

function check(name, cond, extra) {
  console.log(`${cond ? '✅' : '❌'} ${name}${extra ? ' → ' + extra : ''}`)
  if (!cond) process.exitCode = 1
}

const login = await api('POST', '/api/auth/login', { username: 'admin', password: 'admin123' })
check('登录', login.status === 200 && login.data.token)
token = login.data.token

// 1. 往来单位
const sup = await api('POST', '/api/partners', { type: 'supplier', name: '立邦批发商', phone: '13800000001' })
const cus = await api('POST', '/api/partners', { type: 'customer', name: '张师傅装修队', phone: '13900000002' })
check('新增供应商/客户', sup.status === 200 && cus.status === 200)
const supId = sup.data.id, cusId = cus.data.id

// 2. 商品
const p1 = await api('POST', '/api/products', {
  name: '多乐士净味乳胶漆', brand: '多乐士', category: '乳胶漆', spec: '5L', unit: '桶',
  prices: [{ price_type: 'cost', price: 188 }, { price_type: 'retail', price: 260 }, { price_type: 'wholesale', price: 230 }],
})
const p2 = await api('POST', '/api/products', {
  name: '内墙腻子粉', brand: '美巢', category: '腻子粉', spec: '20kg', unit: '袋',
  prices: [{ price_type: 'cost', price: 28 }, { price_type: 'retail', price: 45 }],
})
check('新增商品', p1.status === 200 && p2.status === 200)
const p1Id = p1.data.id, p2Id = p2.data.id

// 3. 进货（赊账 2000）
const purchase = await api('POST', '/api/transactions', {
  type: 'purchase', partner_id: supId, payment_method: 'transfer',
  items: [
    { product_id: p1Id, quantity: 10, unit_price: 188 },
    { product_id: p2Id, quantity: 50, unit_price: 28 },
  ],
  credit_amount: 2000, note: '首批进货',
})
check('进货(10桶乳胶漆+50袋腻子粉=3280，赊2000)', purchase.status === 200)

// 4. 销售（赊账 260）
const sale = await api('POST', '/api/transactions', {
  type: 'sale', partner_id: cusId, payment_method: 'wechat',
  items: [
    { product_id: p1Id, quantity: 3, unit_price: 260 },
    { product_id: p2Id, quantity: 10, unit_price: 45 },
  ],
  credit_amount: 260, note: '张师傅',
})
check('销售(3桶+10袋=1230，赊260)', sale.status === 200)

// 5. 支出/收入
const exp = await api('POST', '/api/transactions', { type: 'expense', amount: 500, payment_method: 'cash', note: '房租水电' })
const inc = await api('POST', '/api/transactions', { type: 'income', amount: 80, payment_method: 'cash', note: '卖废料' })
check('支出/其他收入', exp.status === 200 && inc.status === 200)

// 6. 库存
const stock = await api('GET', '/api/stock')
const p1stock = (stock.data || []).find((s) => s.id === p1Id)
const p2stock = (stock.data || []).find((s) => s.id === p2Id)
check('库存：乳胶漆 10-3=7', p1stock && p1stock.current === 7, JSON.stringify(p1stock))
check('库存：腻子粉 50-10=40', p2stock && p2stock.current === 40, JSON.stringify(p2stock))

// 7. 欠款
const debts = await api('GET', '/api/debts')
const rec = (debts.data || []).find((d) => d.direction === 'receivable')
const pay = (debts.data || []).find((d) => d.direction === 'payable')
check('应收欠款=260', rec && rec.amount === 26000 && rec.paid_amount === 0, JSON.stringify(rec))
check('应付欠款=2000', pay && pay.amount === 200000 && pay.paid_amount === 0, JSON.stringify(pay))

// 8. 还款
const repay = await api('POST', `/api/debts/${rec.id}/payments`, { amount: 160, payment_method: 'cash' })
check('客户还款160', repay.status === 200)
const debts2 = await api('GET', '/api/debts')
const rec2 = (debts2.data || []).find((d) => d.id === rec.id)
check('还款后应收余额=100，状态partial', rec2 && rec2.paid_amount === 16000 && rec2.status === 'partial', JSON.stringify(rec2))

// 9. 报表
const sum = await api('GET', '/api/reports/summary')
check('报表：销售额1230', sum.data.sales === 123000, JSON.stringify(sum.data))
check('报表：进货3280', sum.data.purchases === 328000)
check('报表：利润=1230+80-3280-500=-2470', sum.data.profit === -247000, JSON.stringify(sum.data))
const top = await api('GET', '/api/reports/top-products')
check('热销TOP1=乳胶漆(3桶,780元)', top.data[0] && top.data[0].name.includes('乳胶漆') && top.data[0].amount === 78000, JSON.stringify(top.data[0]))

// 10. 导出 CSV
const expRes = await fetch(`${BASE}/api/export/transactions`, { headers: { Authorization: `Bearer ${token}` } })
const csv = await expRes.text()
check('导出CSV含表头', expRes.status === 200 && csv.includes('序号,类型,金额(元)'), csv.slice(0, 60))
check('导出CSV含4笔账单', csv.split('\r\n').filter((l) => l && !l.startsWith('序号')).length === 4)

// 11. 商品改价保留历史
const price2 = await api('POST', `/api/products/${p1Id}/prices`, { price_type: 'retail', price: 268 })
check('改零售价268', price2.status === 200)
const prodList = await api('GET', '/api/products')
const p1now = (prodList.data || []).find((p) => p.id === p1Id)
check('当前零售价=268(26800分)', p1now.prices.retail.price === 26800, JSON.stringify(p1now.prices))

console.log('\n测试完成' + (process.exitCode ? '（存在失败）' : '（全部通过）'))
