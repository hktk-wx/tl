import type { FastifyInstance } from 'fastify';
import { db } from './db';
import { now, today, toFen } from './lib';
import { authPreHandler } from './auth';
import { broadcast } from './sse';
import { parseIntent } from './ai';

const auth = { preHandler: [authPreHandler] };

// 事务适配器：统一用 execute(sql, args) 的两参形式，内部转成 libsql 的 { sql, args }。
type TxClient = { execute: (sql: string, args?: any[]) => Promise<any> };

async function runTx<T>(fn: (t: TxClient) => Promise<T>): Promise<T> {
  const t = await db.transaction('write');
  const adapter: TxClient = {
    execute: (sql, args) => t.execute({ sql, args: args ?? [] }) as Promise<any>,
  };
  try {
    const result = await fn(adapter);
    await t.commit();
    return result;
  } catch (err) {
    await t.rollback();
    throw err;
  }
}

async function currentPrices(productId: number) {
  const r = await db.execute(
    `SELECT price_type, price, effective_from FROM (
      SELECT price_type, price, effective_from, ROW_NUMBER() OVER (PARTITION BY price_type ORDER BY effective_from DESC, id DESC) rn
      FROM product_prices WHERE product_id=?
    ) WHERE rn=1`,
    [productId],
  );
  const map: Record<string, unknown> = {};
  for (const row of r.rows) map[(row as any).price_type] = row;
  return map;
}

async function priceHistory(productId: number) {
  const r = await db.execute(
    'SELECT id, price_type, price, effective_from, note, created_at FROM product_prices WHERE product_id=? ORDER BY effective_from DESC, id DESC',
    [productId],
  );
  return r.rows;
}

async function partnerBalance(partnerId: number) {
  const rec = await db.execute(
    "SELECT COALESCE(SUM(amount-paid_amount),0) s FROM debts WHERE partner_id=? AND direction='receivable'",
    [partnerId],
  );
  const pay = await db.execute(
    "SELECT COALESCE(SUM(amount-paid_amount),0) s FROM debts WHERE partner_id=? AND direction='payable'",
    [partnerId],
  );
  return { receivable: Number((rec.rows[0] as any).s), payable: Number((pay.rows[0] as any).s) };
}

export function registerRoutes(app: FastifyInstance) {
  // ================= 商品 =================
  app.get('/api/products', auth, async (req) => {
    const { keyword, category, all } = req.query as { keyword?: string; category?: string; all?: string };
    let sql = 'SELECT * FROM products WHERE 1=1';
    const args: any[] = [];
    if (!all) sql += ' AND archived=0';
    if (keyword) {
      sql += ' AND (name LIKE ? OR brand LIKE ?)';
      args.push(`%${keyword}%`, `%${keyword}%`);
    }
    if (category) {
      sql += ' AND category=?';
      args.push(category);
    }
    sql += ' ORDER BY name';
    const r = await db.execute({ sql, args });
    const rows = r.rows as any[];
    return await Promise.all(rows.map(async (row) => ({ ...row, prices: await currentPrices(row.id) })));
  });

  app.get('/api/products/:id', auth, async (req, reply) => {
    const id = Number((req.params as any).id);
    const r = await db.execute('SELECT * FROM products WHERE id=?', [id]);
    const row = r.rows[0] as any;
    if (!row) return reply.code(404).send({ error: '商品不存在' });
    return { ...row, prices: await currentPrices(row.id), history: await priceHistory(row.id) };
  });

  app.post('/api/products', auth, async (req, reply) => {
    const b = req.body as any;
    if (!b.name) return reply.code(400).send({ error: '请输入商品名称' });
    let id = 0;
    await runTx(async (t) => {
      const info = await t.execute(
        'INSERT INTO products (name, brand, category, spec, unit, color, image_url, barcode, notes) VALUES (?,?,?,?,?,?,?,?,?)',
        [b.name, b.brand ?? null, b.category ?? null, b.spec ?? null, b.unit ?? null, b.color ?? null, b.image_url ?? null, b.barcode ?? null, b.notes ?? null],
      );
      id = Number(info.lastInsertRowid);
      for (const p of (b.prices ?? []) as any[]) {
        if (p.price_type && p.price != null && p.price !== '') {
          await t.execute('INSERT INTO product_prices (product_id, price_type, price, effective_from, note) VALUES (?,?,?,?,?)', [
            id,
            p.price_type,
            toFen(p.price),
            p.effective_from ?? today(),
            p.note ?? null,
          ]);
        }
      }
    });
    broadcast('product', { id });
    return { id };
  });

  app.put('/api/products/:id', auth, async (req, reply) => {
    const id = Number((req.params as any).id);
    const b = req.body as any;
    const existing = await db.execute('SELECT id FROM products WHERE id=?', [id]);
    if (!existing.rows[0]) return reply.code(404).send({ error: '商品不存在' });
    await db.execute(
      'UPDATE products SET name=?, brand=?, category=?, spec=?, unit=?, color=?, image_url=?, barcode=?, notes=?, archived=?, updated_at=? WHERE id=?',
      [b.name, b.brand ?? null, b.category ?? null, b.spec ?? null, b.unit ?? null, b.color ?? null, b.image_url ?? null, b.barcode ?? null, b.notes ?? null, b.archived ? 1 : 0, now(), id],
    );
    broadcast('product', { id });
    return { ok: true };
  });

  // 价格
  app.post('/api/products/:id/prices', auth, async (req, reply) => {
    const id = Number((req.params as any).id);
    const b = req.body as any;
    if (!b.price_type || b.price == null || b.price === '') return reply.code(400).send({ error: '请填写价格类型和价格' });
    const existing = await db.execute('SELECT id FROM products WHERE id=?', [id]);
    if (!existing.rows[0]) return reply.code(404).send({ error: '商品不存在' });
    await db.execute(
      'INSERT INTO product_prices (product_id, price_type, price, effective_from, note) VALUES (?,?,?,?,?) ' +
        'ON CONFLICT(product_id, price_type, effective_from) DO UPDATE SET price=excluded.price, note=excluded.note, created_at=excluded.created_at',
      [
        id,
        b.price_type,
        toFen(b.price),
        b.effective_from ?? today(),
        b.note ?? null,
      ],
    );
    broadcast('price', { productId: id });
    return { ok: true };
  });

  // ================= 往来对象（客户/供应商） =================
  app.get('/api/partners', auth, async (req) => {
    const { type } = req.query as { type?: string };
    const r = type
      ? await db.execute('SELECT * FROM partners WHERE type=? OR type=? ORDER BY name', [type, 'both'])
      : await db.execute('SELECT * FROM partners ORDER BY name');
    const rows = r.rows as any[];
    return await Promise.all(rows.map(async (row) => ({ ...row, ...(await partnerBalance(row.id)) })));
  });

  app.post('/api/partners', auth, async (req, reply) => {
    const b = req.body as any;
    if (!b.name) return reply.code(400).send({ error: '请输入名称' });
    const info = await db.execute('INSERT INTO partners (type, name, phone, address, notes) VALUES (?,?,?,?,?)', [b.type ?? 'customer', b.name, b.phone ?? null, b.address ?? null, b.notes ?? null]);
    const id = Number(info.lastInsertRowid);
    broadcast('partner', { id });
    return { id };
  });

  app.put('/api/partners/:id', auth, async (req, reply) => {
    const id = Number((req.params as any).id);
    const b = req.body as any;
    const existing = await db.execute('SELECT id FROM partners WHERE id=?', [id]);
    if (!existing.rows[0]) return reply.code(404).send({ error: '对象不存在' });
    await db.execute('UPDATE partners SET type=?, name=?, phone=?, address=?, notes=? WHERE id=?', [b.type ?? 'customer', b.name, b.phone ?? null, b.address ?? null, b.notes ?? null, id]);
    broadcast('partner', { id });
    return { ok: true };
  });

  app.delete('/api/partners/:id', auth, async (req, reply) => {
    const id = Number((req.params as any).id);
    await db.execute('DELETE FROM partners WHERE id=?', [id]);
    broadcast('partner', { id, deleted: true });
    return { ok: true };
  });

  // ================= 记账 =================
  app.get('/api/transactions', auth, async (req) => {
    const { type, from, to, partnerId } = req.query as any;
    let sql = 'SELECT t.*, p.name AS partner_name FROM transactions t LEFT JOIN partners p ON p.id=t.partner_id WHERE 1=1';
    const args: any[] = [];
    if (type) {
      sql += ' AND t.type=?';
      args.push(type);
    }
    if (from) {
      sql += ' AND date(t.occurred_at) >= ?';
      args.push(from);
    }
    if (to) {
      sql += ' AND date(t.occurred_at) <= ?';
      args.push(to);
    }
    if (partnerId) {
      sql += ' AND t.partner_id=?';
      args.push(Number(partnerId));
    }
    sql += ' ORDER BY t.occurred_at DESC, t.id DESC LIMIT 500';
    const r = await db.execute({ sql, args });
    return r.rows;
  });

  app.get('/api/transactions/:id', auth, async (req, reply) => {
    const id = Number((req.params as any).id);
    const txr = await db.execute('SELECT t.*, p.name AS partner_name, p.phone AS partner_phone, p.address AS partner_address FROM transactions t LEFT JOIN partners p ON p.id=t.partner_id WHERE t.id=?', [id]);
    const tx = txr.rows[0] as any;
    if (!tx) return reply.code(404).send({ error: '账单不存在' });
    const items = await db.execute(
      'SELECT ti.*, pr.name AS product_name, pr.spec, pr.unit FROM transaction_items ti JOIN products pr ON pr.id=ti.product_id WHERE ti.transaction_id=?',
      [id],
    );
    return { ...tx, items: items.rows };
  });

  app.post('/api/transactions', auth, async (req, reply) => {
    const b = req.body as any;
    const type = b.type;
    if (!['sale', 'purchase', 'expense', 'income'].includes(type)) {
      return reply.code(400).send({ error: '账单类型无效' });
    }
    try {
      const id = await runTx(async (t) => {
        // 销售快速录入：按电话找老客户，找不到就新建散客客户
        let partnerId = b.partner_id ?? null;
        if (type === 'sale' && !partnerId && (b.customer_name || b.customer_phone)) {
          if (b.customer_phone) {
            const found = await t.execute("SELECT id FROM partners WHERE phone=? AND type IN ('customer','both') ORDER BY id LIMIT 1", [b.customer_phone]);
            if (found.rows[0]) partnerId = Number((found.rows[0] as any).id);
          }
          if (!partnerId) {
            const pinfo = await t.execute('INSERT INTO partners (type, name, phone, address) VALUES (?,?,?,?)', ['customer', b.customer_name || b.customer_phone || '散客', b.customer_phone ?? null, b.customer_address ?? null]);
            partnerId = Number(pinfo.lastInsertRowid);
          }
        }

        let amount = 0;
        const items: any[] = [];
        if (type === 'sale' || type === 'purchase') {
          for (const it of (b.items ?? []) as any[]) {
            const q = Number(it.quantity);
            const up = toFen(it.unit_price);
            if (!(q > 0) || up < 0) throw new Error('数量和单价不合法');
            items.push({ ...it, quantity: q, unit_price: up, amount: Math.round(q * up) });
          }
          if (!items.length) throw new Error('销售/进货至少需要一条商品明细');
          amount = items.reduce((s: number, it) => s + it.amount, 0);
        } else {
          amount = toFen(b.amount);
          if (amount < 0) throw new Error('金额不能为负');
        }

        const info = await t.execute(
          'INSERT INTO transactions (type, partner_id, amount, payment_method, note, occurred_at) VALUES (?,?,?,?,?,?)',
          [type, partnerId, amount, b.payment_method ?? null, b.note ?? null, b.occurred_at ?? now()],
        );
        const txId = Number(info.lastInsertRowid);

        for (const it of items) {
          await t.execute('INSERT INTO transaction_items (transaction_id, product_id, quantity, unit_price, amount, price_type) VALUES (?,?,?,?,?,?)', [
            txId,
            it.product_id,
            it.quantity,
            it.unit_price,
            it.amount,
            it.price_type ?? null,
          ]);
        }

        const credit = toFen(b.credit_amount ?? 0);
        if (credit > 0) {
          if (!partnerId) throw new Error('赊账需要选择客户/供应商');
          if (credit > amount) throw new Error('赊账金额不能超过总金额');
          const direction = type === 'sale' ? 'receivable' : 'payable';
          await t.execute(
            "INSERT INTO debts (partner_id, direction, transaction_id, amount, paid_amount, status, note, due_date) VALUES (?,?,?,?,0,'open',?,?)",
            [partnerId, direction, txId, credit, b.note ?? null, b.due_date ?? null],
          );
        }
        return txId;
      });
      broadcast('tx', { id });
      return { id };
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message });
    }
  });

  app.delete('/api/transactions/:id', auth, async (req, reply) => {
    const id = Number((req.params as any).id);
    const txr = await db.execute('SELECT * FROM transactions WHERE id=?', [id]);
    const tx = txr.rows[0] as any;
    if (!tx) return reply.code(404).send({ error: '账单不存在' });
    const debts = await db.execute('SELECT * FROM debts WHERE transaction_id=?', [id]);
    for (const d of debts.rows as any[]) {
      const paid = await db.execute('SELECT COALESCE(SUM(amount),0) s FROM debt_payments WHERE debt_id=?', [d.id]);
      if (Number((paid.rows[0] as any).s) > 0) return reply.code(400).send({ error: '该账单关联的欠款已有还款记录，请先删除还款记录' });
    }
    await runTx(async (t) => {
      await t.execute('DELETE FROM debts WHERE transaction_id=?', [id]);
      await t.execute('DELETE FROM transaction_items WHERE transaction_id=?', [id]);
      await t.execute('DELETE FROM transactions WHERE id=?', [id]);
    });
    broadcast('tx', { id, deleted: true });
    return { ok: true };
  });

  // ================= 赊账 =================
  app.get('/api/debts', auth, async (req) => {
    const { direction, status, partnerId } = req.query as any;
    let sql = 'SELECT d.*, p.name AS partner_name, p.phone AS partner_phone FROM debts d JOIN partners p ON p.id=d.partner_id WHERE 1=1';
    const args: any[] = [];
    if (direction) {
      sql += ' AND d.direction=?';
      args.push(direction);
    }
    if (status) {
      sql += ' AND d.status=?';
      args.push(status);
    }
    if (partnerId) {
      sql += ' AND d.partner_id=?';
      args.push(Number(partnerId));
    }
    sql += ' ORDER BY d.status ASC, d.created_at DESC';
    const r = await db.execute({ sql, args });
    return r.rows;
  });

  app.post('/api/debts/:id/payments', auth, async (req, reply) => {
    const id = Number((req.params as any).id);
    const b = req.body as any;
    const debtR = await db.execute('SELECT * FROM debts WHERE id=?', [id]);
    const debt = debtR.rows[0] as any;
    if (!debt) return reply.code(404).send({ error: '欠款不存在' });
    const amount = toFen(b.amount);
    if (amount <= 0) return reply.code(400).send({ error: '还款金额必须大于 0' });
    if (debt.paid_amount + amount > debt.amount) return reply.code(400).send({ error: '还款金额超过欠款余额' });
    await runTx(async (t) => {
      await t.execute('INSERT INTO debt_payments (debt_id, amount, paid_at, payment_method, note) VALUES (?,?,?,?,?)', [
        id,
        amount,
        b.paid_at ?? now(),
        b.payment_method ?? null,
        b.note ?? null,
      ]);
      const newPaid = debt.paid_amount + amount;
      const status = newPaid >= debt.amount ? 'settled' : 'partial';
      await t.execute('UPDATE debts SET paid_amount=?, status=?, settled_at=? WHERE id=?', [newPaid, status, status === 'settled' ? now() : null, id]);
    });
    broadcast('debt', { id });
    return { ok: true };
  });

  app.get('/api/debts/:id/payments', auth, async (req) => {
    const id = Number((req.params as any).id);
    const r = await db.execute('SELECT * FROM debt_payments WHERE debt_id=? ORDER BY paid_at DESC', [id]);
    return r.rows;
  });

  app.delete('/api/debts/:id/payments/:pid', auth, async (req, reply) => {
    const id = Number((req.params as any).id);
    const pid = Number((req.params as any).pid);
    const pR = await db.execute('SELECT * FROM debt_payments WHERE id=? AND debt_id=?', [pid, id]);
    const p = pR.rows[0] as any;
    if (!p) return reply.code(404).send({ error: '还款记录不存在' });
    await runTx(async (t) => {
      await t.execute('DELETE FROM debt_payments WHERE id=?', [pid]);
      const debtR = await t.execute('SELECT * FROM debts WHERE id=?', [id]);
      const debt = debtR.rows[0] as any;
      const newPaid = debt.paid_amount - p.amount;
      const status = newPaid <= 0 ? 'open' : newPaid >= debt.amount ? 'settled' : 'partial';
      await t.execute('UPDATE debts SET paid_amount=?, status=?, settled_at=? WHERE id=?', [newPaid, status, status === 'settled' ? now() : null, id]);
    });
    broadcast('debt', { id });
    return { ok: true };
  });

  // ================= 库存 =================
  app.get('/api/stock', auth, async () => {
    const r = await db.execute(
      `SELECT p.id, p.name, p.brand, p.spec, p.unit, p.category,
        COALESCE((SELECT SUM(ti.quantity) FROM transaction_items ti JOIN transactions t ON t.id=ti.transaction_id WHERE ti.product_id=p.id AND t.type='purchase'),0) AS purchased,
        COALESCE((SELECT SUM(ti.quantity) FROM transaction_items ti JOIN transactions t ON t.id=ti.transaction_id WHERE ti.product_id=p.id AND t.type='sale'),0) AS sold,
        COALESCE((SELECT SUM(quantity) FROM stock_adjustments WHERE product_id=p.id),0) AS adjusted
      FROM products p WHERE p.archived=0 ORDER BY p.name`,
    );
    return (r.rows as any[]).map((row) => ({ ...row, current: row.purchased - row.sold + row.adjusted }));
  });

  app.get('/api/stock-adjustments', auth, async () => {
    const r = await db.execute('SELECT s.*, p.name AS product_name FROM stock_adjustments s JOIN products p ON p.id=s.product_id ORDER BY s.occurred_at DESC LIMIT 200');
    return r.rows;
  });

  app.post('/api/stock-adjustments', auth, async (req, reply) => {
    const b = req.body as any;
    const q = Number(b.quantity);
    if (!b.product_id || !Number.isFinite(q) || q === 0) return reply.code(400).send({ error: '请填写商品和调整数量' });
    const info = await db.execute('INSERT INTO stock_adjustments (product_id, quantity, reason, occurred_at) VALUES (?,?,?,?)', [
      b.product_id,
      q,
      b.reason ?? null,
      b.occurred_at ?? now(),
    ]);
    const id = Number(info.lastInsertRowid);
    broadcast('stock', { id });
    return { id };
  });

  // ================= 报表 =================
  app.get('/api/reports/summary', auth, async (req) => {
    const { from, to } = req.query as any;
    const f = from || today();
    const t = to || today();
    const sum = async (type: string) => {
      const r = await db.execute('SELECT COALESCE(SUM(amount),0) s FROM transactions WHERE type=? AND date(occurred_at) BETWEEN ? AND ?', [type, f, t]);
      return Number((r.rows[0] as any).s);
    };
    const sales = await sum('sale');
    const purchases = await sum('purchase');
    const expenses = await sum('expense');
    const income = await sum('income');
    return { from: f, to: t, sales, purchases, expenses, income, profit: sales + income - purchases - expenses };
  });

  app.get('/api/reports/top-products', auth, async (req) => {
    const { from, to } = req.query as any;
    const f = from || today();
    const t = to || today();
    const r = await db.execute(
      `SELECT p.id, p.name, p.spec, p.unit, SUM(ti.quantity) AS qty, SUM(ti.amount) AS amount
      FROM transaction_items ti JOIN transactions t ON t.id=ti.transaction_id JOIN products p ON p.id=ti.product_id
      WHERE t.type='sale' AND date(t.occurred_at) BETWEEN ? AND ?
      GROUP BY p.id ORDER BY amount DESC LIMIT 10`,
      [f, t],
    );
    return r.rows;
  });

  app.get('/api/reports/debt-summary', auth, async () => {
    const rec = await db.execute("SELECT COALESCE(SUM(amount-paid_amount),0) s FROM debts WHERE direction='receivable'");
    const pay = await db.execute("SELECT COALESCE(SUM(amount-paid_amount),0) s FROM debts WHERE direction='payable'");
    return { receivable: Number((rec.rows[0] as any).s), payable: Number((pay.rows[0] as any).s) };
  });

  // ================= 导出 =================
  app.get('/api/export/transactions', auth, async (req, reply) => {
    const { from, to } = req.query as any;
    const f = from || today();
    const t = to || today();
    const r = await db.execute(
      'SELECT t.id, t.type, t.amount, t.payment_method, t.note, t.occurred_at, p.name AS partner FROM transactions t LEFT JOIN partners p ON p.id=t.partner_id WHERE date(t.occurred_at) BETWEEN ? AND ? ORDER BY t.occurred_at',
      [f, t],
    );
    const rows = r.rows as any[];
    const typeName = (x: string) => ({ sale: '销售', purchase: '进货', expense: '支出', income: '其他收入' } as Record<string, string>)[x] ?? x;
    const esc = (v: unknown) => String(v ?? '').replace(/[\r\n,]/g, (m) => (m === ',' ? '，' : ' '));
    const lines = [['序号', '类型', '金额(元)', '收款方式', '备注', '发生时间', '往来对象'].join(',')];
    rows.forEach((row, i) => {
      lines.push([i + 1, typeName(row.type), (row.amount / 100).toFixed(2), esc(row.payment_method), esc(row.note), esc(row.occurred_at), esc(row.partner)].join(','));
    });
    const csv = '\uFEFF' + lines.join('\r\n');
    reply.header('Content-Type', 'text/csv; charset=utf-8');
    const filename = `账单_${f}_${t}.csv`;
    reply.header('Content-Disposition', `attachment; filename="ledger_${f}_${t}.csv"; filename*=UTF-8''${encodeURIComponent(filename)}`);
    return reply.send(csv);
  });

  app.post('/api/ai/parse', auth, async (req) => {
    const { text } = (req.body ?? {}) as { text?: string };
    if (!text || typeof text !== 'string' || !text.trim()) {
      return { intent: 'unknown', slots: {} };
    }
    try {
      return await parseIntent(text.trim());
    } catch (err) {
      req.log.error(err);
      return { intent: 'unknown', slots: {}, error: err instanceof Error ? err.message : '解析失败' };
    }
  });
}
