import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

@Injectable()
export class DbService implements OnModuleDestroy {
  readonly db: Database.Database;

  constructor() {
    const file = resolve(process.env.DATABASE_PATH || resolve(__dirname, '../data/orders.db'));
    mkdirSync(dirname(file), { recursive: true });
    this.db = new Database(file);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS customers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sku TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        unit TEXT NOT NULL DEFAULT 'ชิ้น',
        price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
        stock_on_hand INTEGER NOT NULL DEFAULT 0 CHECK (stock_on_hand >= 0),
        stock_reserved INTEGER NOT NULL DEFAULT 0 CHECK (stock_reserved >= 0 AND stock_reserved <= stock_on_hand),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_no TEXT UNIQUE,
        customer_id INTEGER NOT NULL REFERENCES customers(id),
        status TEXT NOT NULL CHECK (status IN ('pending_stock', 'ready', 'fulfilled', 'cancelled')),
        delivery_date TEXT,
        delivery_address TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL REFERENCES orders(id),
        product_id INTEGER NOT NULL REFERENCES products(id),
        sku TEXT NOT NULL,
        name TEXT NOT NULL,
        unit TEXT NOT NULL,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
        UNIQUE(order_id, product_id)
      );
      CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status);
    `);
    if ((this.db.prepare('SELECT COUNT(*) AS n FROM products').get() as { n: number }).n === 0) {
      const seed = this.db.transaction(() => {
        const p = this.db.prepare('INSERT INTO products (sku, name, unit, price_cents, stock_on_hand) VALUES (?, ?, ?, ?, ?)');
        p.run('SKU-001', 'น้ำดื่มแพ็ก 12 ขวด', 'แพ็ก', 7200, 85);
        p.run('SKU-002', 'กาแฟสำเร็จรูป 3 in 1', 'ลัง', 42000, 32);
        p.run('SKU-003', 'กระดาษทิชชู 24 ม้วน', 'แพ็ก', 18500, 18);
        p.run('SKU-004', 'น้ำยาล้างจาน 3.6 ลิตร', 'แกลลอน', 13900, 0);
        p.run('SKU-005', 'ข้าวหอมมะลิ 5 กก.', 'ถุง', 24500, 42);
        const c = this.db.prepare('INSERT INTO customers (name, phone, address) VALUES (?, ?, ?)');
        c.run('ร้านโชคดีมาร์ท', '0812345678', '123 ถนนสุขุมวิท กรุงเทพฯ');
        c.run('ร้านบ้านสวน', '0891234567', '45 ถนนนิมมานเหมินท์ เชียงใหม่');
        c.run('ร้านค้าตัวอย่าง', '0861112222', '88 ถนนมิตรภาพ ขอนแก่น');
      });
      seed();
    }
  }

  onModuleDestroy() { this.db.close(); }
}
