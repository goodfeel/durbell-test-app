const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { DbService } = require('../dist/db.service');
const { OrderService } = require('../dist/order.service');

test('reserves, waits for stock, rechecks and fulfils orders', () => {
  const dir = mkdtempSync(join(tmpdir(), 'order-desk-'));
  process.env.DATABASE_PATH = join(dir, 'test.db');
  const store = new DbService();
  const service = new OrderService(store);
  try {
    const customer = service.customers()[0];
    const product = service.products().find(p => p.available > 10);
    const first = service.createOrder({ customer_id: customer.id, items: [{ product_id: product.id, quantity: 4 }] });
    assert.equal(first.status, 'ready');
    assert.equal(service.products().find(p => p.id === product.id).stock_reserved, 4);

    const pending = service.createOrder({ customer_id: customer.id, items: [{ product_id: product.id, quantity: product.stock_on_hand }] });
    assert.equal(pending.status, 'pending_stock');
    assert.equal(pending.items[0].shortage, 4);
    assert.equal(service.recheck(pending.id).status, 'pending_stock');

    service.adjustStock(product.id, { delta: 4 });
    assert.equal(service.recheck(pending.id).status, 'ready');
    assert.equal(service.products().find(p => p.id === product.id).stock_reserved, product.stock_on_hand + 4);

    assert.equal(service.complete(first.id).status, 'fulfilled');
    const after = service.products().find(p => p.id === product.id);
    assert.equal(after.stock_on_hand, product.stock_on_hand);
    assert.equal(after.stock_reserved, product.stock_on_hand);
    assert.equal(service.cancel(pending.id).status, 'cancelled');
    assert.equal(service.products().find(p => p.id === product.id).stock_reserved, 0);
  } finally {
    store.onModuleDestroy();
    delete process.env.DATABASE_PATH;
    rmSync(dir, { recursive: true, force: true });
  }
});
