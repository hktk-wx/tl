import { createClient, type Client } from '@libsql/client';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });

// libsql 本地文件数据库（prebuilt 原生绑定来自 npm registry，无需本地编译、无需 GitHub）
export const db: Client = createClient({ url: `file:${path.join(dataDir, 'ledger.db')}` });

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    brand TEXT,
    category TEXT,
    spec TEXT,
    unit TEXT,
    color TEXT,
    image_url TEXT,
    barcode TEXT UNIQUE,
    notes TEXT,
    archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`,
  `CREATE TABLE IF NOT EXISTS product_prices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    price_type TEXT NOT NULL,
    price INTEGER NOT NULL,
    effective_from TEXT NOT NULL DEFAULT (date('now','localtime')),
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    UNIQUE(product_id, price_type, effective_from)
  )`,
  `CREATE TABLE IF NOT EXISTS partners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL DEFAULT 'customer',
    name TEXT NOT NULL,
    phone TEXT,
    address TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`,
  `CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    partner_id INTEGER REFERENCES partners(id) ON DELETE SET NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    payment_method TEXT,
    note TEXT,
    occurred_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`,
  `CREATE TABLE IF NOT EXISTS transaction_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    transaction_id INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id),
    quantity REAL NOT NULL,
    unit_price INTEGER NOT NULL,
    amount INTEGER NOT NULL,
    price_type TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS debts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    partner_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    direction TEXT NOT NULL,
    transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
    amount INTEGER NOT NULL,
    paid_amount INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    note TEXT,
    due_date TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    settled_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS debt_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    debt_id INTEGER NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL,
    paid_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    payment_method TEXT,
    note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`,
  `CREATE TABLE IF NOT EXISTS stock_adjustments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity REAL NOT NULL,
    reason TEXT,
    occurred_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_prices_product ON product_prices(product_id)`,
  `CREATE INDEX IF NOT EXISTS idx_items_tx ON transaction_items(transaction_id)`,
  `CREATE INDEX IF NOT EXISTS idx_items_product ON transaction_items(product_id)`,
  `CREATE INDEX IF NOT EXISTS idx_tx_type_time ON transactions(type, occurred_at)`,
  `CREATE INDEX IF NOT EXISTS idx_debts_partner ON debts(partner_id)`,
];

export async function initDb(): Promise<void> {
  for (const sql of SCHEMA) await db.execute(sql);
  // 迁移：老库给 partners 补 address 列
  const cols = await db.execute('PRAGMA table_info(partners)');
  if (!(cols.rows as any[]).some((c) => c.name === 'address')) {
    await db.execute('ALTER TABLE partners ADD COLUMN address TEXT');
  }
  // 首次启动生成默认账号 admin / admin123（可用环境变量 INITIAL_PASSWORD 覆盖）
  const r = await db.execute('SELECT COUNT(*) AS c FROM users');
  const count = Number((r.rows[0] as any).c);
  if (count === 0) {
    const pw = process.env.INITIAL_PASSWORD || 'admin123';
    await db.execute('INSERT INTO users (username, password_hash) VALUES (?, ?)', ['admin', bcrypt.hashSync(pw, 10)]);
  }
}
