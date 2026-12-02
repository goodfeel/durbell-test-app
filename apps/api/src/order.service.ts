import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DbService } from './db.service';

type Product = { id: number; sku: string; name: string; unit: string; price_cents: number; stock_on_hand: number; stock_reserved: number };
type Order = { id: number; order_no: string; customer_id: number; status: string; delivery_date: string | null; delivery_address: string; notes: string; created_at: string; updated_at: string; customer_name: string; customer_phone: string };
type OrderItem = { id: number; order_id: number; product_id: number; sku: string; name: string; unit: string; quantity: number; price_cents: number };

function text(value: unknown, label: string, required = true): string {
  if (typeof value !== 'string') throw new BadRequestException(`${label}ไม่ถูกต้อง`);
  const result = value.trim();
  if (required && !result) throw new BadRequestException(`กรุณาระบุ${label}`);
  return result;
}
function positiveInt(value: unknown, label: string): number {
  if (!Number.isSafeInteger(value) || Number(value) <= 0) throw new BadRequestException(`${label}ต้องเป็นจำนวนเต็มมากกว่า 0`);
  return Number(value);
}
function nonnegativeInt(value: unknown, label: string): number {
  if (!Number.isSafeInteger(value) || Number(value) < 0) throw new BadRequestException(`${label}ต้องเป็นจำนวนเต็มตั้งแต่ 0`);
  return Number(value);
}

@Injectable()
export class OrderService {
  constructor(private readonly store: DbService) {}
  private get db() { return this.store.db; }

  products() {
    return this.db.prepare('SELECT *, stock_on_hand - stock_reserved AS available FROM products ORDER BY name').all();
  }
  customers() {
    return this.db.prepare('SELECT * FROM customers ORDER BY name').all();
  }
  createCustomer(input: Record<string, unknown>) {
    const name = text(input.name, 'ชื่อลูกค้า');
    const phone = text(input.phone ?? '', 'เบอร์โทร', false);
    const address = text(input.address ?? '', 'ที่อยู่', false);
    const result = this.db.prepare('INSERT INTO customers (name, phone, address) VALUES (?, ?, ?)').run(name, phone, address);
    return this.db.prepare('SELECT * FROM customers WHERE id = ?').get(result.lastInsertRowid);
  }
  createProduct(input: Record<string, unknown>) {
    const sku = text(input.sku, 'รหัสสินค้า');
    const name = text(input.name, 'ชื่อสินค้า');
    const unit = text(input.unit ?? 'ชิ้น', 'หน่วย');
    const priceCents = nonnegativeInt(input.price_cents, 'ราคา');
    const stock = nonnegativeInt(input.stock_on_hand ?? 0, 'จำนวนคงเหลือ');
    try {
      const result = this.db.prepare('INSERT INTO products (sku, name, unit, price_cents, stock_on_hand) VALUES (?, ?, ?, ?, ?)').run(sku, name, unit, priceCents, stock);
      return this.db.prepare('SELECT * FROM products WHERE id = ?').get(result.lastInsertRowid);
    } catch (error) {
      if (String(error).includes('UNIQUE')) throw new BadRequestException('รหัสสินค้านี้มีอยู่แล้ว');
      throw error;
    }
  }
  adjustStock(id: number, input: Record<string, unknown>) {
    const delta = input.delta;
    if (!Number.isSafeInteger(delta) || delta === 0) throw new BadRequestException('จำนวนที่ปรับต้องเป็นจำนวนเต็มและไม่เท่ากับ 0');
    const product = this.db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Product | undefined;
    if (!product) throw new NotFoundException('ไม่พบสินค้า');
    if (product.stock_on_hand + Number(delta) < product.stock_reserved) throw new BadRequestException('ลดสต็อกต่ำกว่าจำนวนที่จองไว้ไม่ได้');
    this.db.prepare('UPDATE products SET stock_on_hand = stock_on_hand + ? WHERE id = ?').run(delta, id);
    return this.db.prepare('SELECT *, stock_on_hand - stock_reserved AS available FROM products WHERE id = ?').get(id);
  }
  orders() {
    return this.db.prepare(`SELECT o.*, c.name AS customer_name, c.phone AS customer_phone,
      COALESCE(SUM(i.quantity * i.price_cents), 0) AS total_cents,
      COUNT(i.id) AS item_count
      FROM orders o JOIN customers c ON c.id = o.customer_id
      LEFT JOIN order_items i ON i.order_id = o.id
      GROUP BY o.id ORDER BY o.id DESC`).all();
  }
  order(id: number) {
    const order = this.db.prepare(`SELECT o.*, c.name AS customer_name, c.phone AS customer_phone
      FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.id = ?`).get(id) as Order | undefined;
    if (!order) throw new NotFoundException('ไม่พบออเดอร์');
    const items = this.db.prepare(`SELECT i.*, p.stock_on_hand - p.stock_reserved AS available
      FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = ? ORDER BY i.id`).all(id) as (OrderItem & { available: number })[];
    return { ...order, items: items.map(i => ({ ...i, shortage: order.status === 'pending_stock' ? Math.max(0, i.quantity - i.available) : 0 })), total_cents: items.reduce((sum, i) => sum + i.quantity * i.price_cents, 0) };
  }
  createOrder(input: Record<string, unknown>) {
    const customerId = positiveInt(input.customer_id, 'ลูกค้า');
    const customer = this.db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId) as { address: string } | undefined;
    if (!customer) throw new BadRequestException('ไม่พบลูกค้า');
    if (!Array.isArray(input.items) || input.items.length === 0) throw new BadRequestException('กรุณาเพิ่มสินค้าอย่างน้อย 1 รายการ');
    if (input.items.length > 100) throw new BadRequestException('เพิ่มสินค้าได้สูงสุด 100 รายการ');
    const seen = new Set<number>();
    const lines = input.items.map(raw => {
      if (!raw || typeof raw !== 'object') throw new BadRequestException('รายการสินค้าไม่ถูกต้อง');
      const item = raw as Record<string, unknown>;
      const productId = positiveInt(item.product_id, 'สินค้า');
      const quantity = positiveInt(item.quantity, 'จำนวน');
      if (seen.has(productId)) throw new BadRequestException('มีสินค้าซ้ำในออเดอร์');
      seen.add(productId);
      const product = this.db.prepare('SELECT * FROM products WHERE id = ?').get(productId) as Product | undefined;
      if (!product) throw new BadRequestException(`ไม่พบสินค้า ${productId}`);
      return { product, quantity };
    });
    const deliveryDate = input.delivery_date === '' || input.delivery_date == null ? null : text(input.delivery_date, 'วันที่ส่ง');
    if (deliveryDate && !/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)) throw new BadRequestException('วันที่ส่งต้องเป็น YYYY-MM-DD');
    const address = text(input.delivery_address ?? customer.address, 'ที่อยู่จัดส่ง', false);
    const notes = text(input.notes ?? '', 'หมายเหตุ', false);
    const create = this.db.transaction(() => {
      // Re-read stock inside the transaction so simultaneous orders cannot reserve the same units.
      const ready = lines.every(({ product, quantity }) => {
        const current = this.db.prepare('SELECT stock_on_hand, stock_reserved FROM products WHERE id = ?').get(product.id) as Product;
        return current.stock_on_hand - current.stock_reserved >= quantity;
      });
      const result = this.db.prepare('INSERT INTO orders (customer_id, status, delivery_date, delivery_address, notes) VALUES (?, ?, ?, ?, ?)')
        .run(customerId, ready ? 'ready' : 'pending_stock', deliveryDate, address, notes);
      const id = Number(result.lastInsertRowid);
      this.db.prepare('UPDATE orders SET order_no = ? WHERE id = ?').run(`SO-${String(id).padStart(5, '0')}`, id);
      const insert = this.db.prepare('INSERT INTO order_items (order_id, product_id, sku, name, unit, quantity, price_cents) VALUES (?, ?, ?, ?, ?, ?, ?)');
      const reserve = this.db.prepare('UPDATE products SET stock_reserved = stock_reserved + ? WHERE id = ?');
      for (const { product, quantity } of lines) {
        insert.run(id, product.id, product.sku, product.name, product.unit, quantity, product.price_cents);
        if (ready) reserve.run(quantity, product.id);
      }
      return id;
    });
    return this.order(create());
  }
  recheck(id: number) {
    const run = this.db.transaction(() => {
      const order = this.order(id);
      if (order.status !== 'pending_stock') throw new BadRequestException('ตรวจสต็อกซ้ำได้เฉพาะออเดอร์รอสินค้า');
      const enough = order.items.every(item => item.available >= item.quantity);
      if (enough) {
        for (const item of order.items) this.db.prepare('UPDATE products SET stock_reserved = stock_reserved + ? WHERE id = ?').run(item.quantity, item.product_id);
        this.db.prepare("UPDATE orders SET status = 'ready', updated_at = datetime('now') WHERE id = ?").run(id);
      }
    });
    run();
    return this.order(id);
  }
  complete(id: number) {
    const run = this.db.transaction(() => {
      const order = this.order(id);
      if (order.status !== 'ready') throw new BadRequestException('ปิดออเดอร์ได้เฉพาะรายการพร้อมหยิบ');
      for (const item of order.items) this.db.prepare('UPDATE products SET stock_on_hand = stock_on_hand - ?, stock_reserved = stock_reserved - ? WHERE id = ?').run(item.quantity, item.quantity, item.product_id);
      this.db.prepare("UPDATE orders SET status = 'fulfilled', updated_at = datetime('now') WHERE id = ?").run(id);
    });
    run();
    return this.order(id);
  }
  cancel(id: number) {
    const run = this.db.transaction(() => {
      const order = this.order(id);
      if (order.status === 'fulfilled' || order.status === 'cancelled') throw new BadRequestException('ยกเลิกออเดอร์นี้ไม่ได้');
      if (order.status === 'ready') {
        for (const item of order.items) this.db.prepare('UPDATE products SET stock_reserved = stock_reserved - ? WHERE id = ?').run(item.quantity, item.product_id);
      }
      this.db.prepare("UPDATE orders SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?").run(id);
    });
    run();
    return this.order(id);
  }
  stats() {
    const counts = this.db.prepare(`SELECT
      SUM(CASE WHEN status = 'pending_stock' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status = 'ready' THEN 1 ELSE 0 END) AS ready,
      SUM(CASE WHEN status = 'fulfilled' THEN 1 ELSE 0 END) AS fulfilled
      FROM orders`).get() as { pending: number | null; ready: number | null; fulfilled: number | null };
    const low = this.db.prepare('SELECT COUNT(*) AS count FROM products WHERE stock_on_hand - stock_reserved <= 5').get() as { count: number };
    return { pending: counts.pending || 0, ready: counts.ready || 0, fulfilled: counts.fulfilled || 0, low_stock: low.count };
  }
}
