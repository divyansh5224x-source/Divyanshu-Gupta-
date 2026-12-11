import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

async function startTestServer() {
  const { app, db } = createApp({ dbPath: ':memory:', seed: true });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  async function req(path, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      headers: {
        ...(options.body && typeof options.body === 'string' && !options.headers?.['Content-Type']
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...options.headers,
      },
      ...options,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // CSV / plain text
    }
    return { status: res.status, json, text };
  }

  return {
    req,
    close: () =>
      new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      }),
  };
}

test('Dashboard and seeded data load cleanly', async (t) => {
  const ctx = await startTestServer();
  t.after(ctx.close);

  const dash = await ctx.req('/dashboard');
  assert.equal(dash.status, 200);
  assert.ok(dash.json.kpis.total_skus >= 14);
  assert.ok(dash.json.kpis.warehouse_count >= 4);
  assert.ok(dash.json.low_stock_alerts.length > 0);
});

test('Product CRUD, stock adjustments, and negative-stock guard', async (t) => {
  const ctx = await startTestServer();
  t.after(ctx.close);

  const locs = await ctx.req('/locations');
  const whEast = locs.json.find((l) => l.code === 'WH-EAST');

  // Create product with initial stock
  const created = await ctx.req('/products', {
    method: 'POST',
    body: JSON.stringify({
      sku: 'TST-9001',
      name: 'Test Barcode Scanner',
      unit_cost: 40,
      unit_price: 85,
      reorder_point: 5,
      location_id: whEast.id,
      initial_quantity: 10,
    }),
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.total_stock, 10);

  // Stock Out 4 -> 6 left
  const outRes = await ctx.req('/stock/adjust', {
    method: 'POST',
    body: JSON.stringify({
      product_id: created.json.id,
      location_id: whEast.id,
      mode: 'out',
      quantity: 4,
      reference: 'SO-99',
      reason: 'Order shipped',
    }),
  });
  assert.equal(outRes.status, 200);
  assert.equal(outRes.json.quantity, 6);

  // Attempt Stock Out 20 -> rejected (insufficient stock)
  const overOut = await ctx.req('/stock/adjust', {
    method: 'POST',
    body: JSON.stringify({
      product_id: created.json.id,
      location_id: whEast.id,
      mode: 'out',
      quantity: 20,
    }),
  });
  assert.equal(overOut.status, 400);

  // Audit log recorded creation and stock_out
  const logs = await ctx.req(`/audit-logs?productId=${created.json.id}`);
  assert.equal(logs.status, 200);
  assert.ok(logs.json.items.some((l) => l.action === 'stock_out' && l.quantity_delta === -4));
});

test('Multi-warehouse transfer moves stock atomically', async (t) => {
  const ctx = await startTestServer();
  t.after(ctx.close);

  const locs = await ctx.req('/locations');
  const whEast = locs.json.find((l) => l.code === 'WH-EAST');
  const whWest = locs.json.find((l) => l.code === 'WH-WEST');

  const prods = await ctx.req('/products?search=ELC-1001');
  const prod = prods.json[0];
  const eastBefore = prod.stock_by_location.find((l) => l.location_id === whEast.id).quantity;
  const westBefore = prod.stock_by_location.find((l) => l.location_id === whWest.id).quantity;

  const trf = await ctx.req('/transfers', {
    method: 'POST',
    body: JSON.stringify({
      product_id: prod.id,
      from_location_id: whEast.id,
      to_location_id: whWest.id,
      quantity: 5,
      notes: 'Unit test rebalance',
    }),
  });
  assert.equal(trf.status, 201);
  assert.match(trf.json.reference_code, /^TRF-/);

  const updated = await ctx.req(`/products/${prod.id}`);
  const eastAfter = updated.json.stock_by_location.find((l) => l.location_id === whEast.id).quantity;
  const westAfter = updated.json.stock_by_location.find((l) => l.location_id === whWest.id).quantity;

  assert.equal(eastAfter, eastBefore - 5);
  assert.equal(westAfter, westBefore + 5);
});

test('Purchase Order creation and partial/full receiving increments warehouse stock', async (t) => {
  const ctx = await startTestServer();
  t.after(ctx.close);

  const [sups, locs, prods] = await Promise.all([
    ctx.req('/suppliers'),
    ctx.req('/locations'),
    ctx.req('/products?search=ELC-1004'),
  ]);
  const supplier = sups.json[0];
  const whEast = locs.json.find((l) => l.code === 'WH-EAST');
  const prod = prods.json[0];
  const stockBefore =
    prod.stock_by_location.find((l) => l.location_id === whEast.id)?.quantity ?? 0;

  const po = await ctx.req('/purchase-orders', {
    method: 'POST',
    body: JSON.stringify({
      supplier_id: supplier.id,
      destination_location_id: whEast.id,
      status: 'ordered',
      items: [{ product_id: prod.id, quantity_ordered: 30, unit_cost: 44 }],
    }),
  });
  assert.equal(po.status, 201);
  assert.equal(po.json.status, 'ordered');

  const lineId = po.json.items[0].id;

  // Partial receive 12
  const partialRes = await ctx.req(`/purchase-orders/${po.json.id}/receive`, {
    method: 'POST',
    body: JSON.stringify({
      items: [{ purchase_order_item_id: lineId, quantity_received: 12 }],
    }),
  });
  assert.equal(partialRes.status, 200);
  assert.equal(partialRes.json.status, 'partial');

  // Remaining receive 18
  const fullRes = await ctx.req(`/purchase-orders/${po.json.id}/receive`, {
    method: 'POST',
    body: JSON.stringify({
      items: [{ purchase_order_item_id: lineId, quantity_received: 18 }],
    }),
  });
  assert.equal(fullRes.status, 200);
  assert.equal(fullRes.json.status, 'received');

  const updatedProd = await ctx.req(`/products/${prod.id}`);
  const stockAfter = updatedProd.json.stock_by_location.find(
    (l) => l.location_id === whEast.id
  ).quantity;
  assert.equal(stockAfter, stockBefore + 30);
});

test('CSV import creates/updates products and CSV export returns valid CSV', async (t) => {
  const ctx = await startTestServer();
  t.after(ctx.close);

  const csvPayload = [
    'sku,name,category,supplier,unit,unit_cost,unit_price,reorder_point,location_code,quantity',
    'CSV-7001,"Heavy Duty Label Printer, Pro",Electronics,Apex Precision Hardware,pcs,190,320,5,WH-EAST,14',
  ].join('\n');

  const imp = await ctx.req('/csv/products/import', {
    method: 'POST',
    headers: { 'Content-Type': 'text/csv' },
    body: csvPayload,
  });
  assert.equal(imp.status, 200);
  assert.equal(imp.json.created, 1);
  assert.equal(imp.json.stock_updated, 1);

  const exp = await ctx.req('/csv/products/export');
  assert.equal(exp.status, 200);
  assert.ok(exp.text.includes('CSV-7001'));
  assert.ok(exp.text.includes('"Heavy Duty Label Printer, Pro"'));
});
