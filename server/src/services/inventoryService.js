import {
  AppError,
  assertNonNegativeInt,
  assertNonNegativeNumber,
  assertPositiveInt,
} from '../utils/errors.js';
import { parseCsv, toCsv } from '../utils/csv.js';

function computeStockStatus(totalStock, reorderPoint) {
  if (totalStock <= 0) return 'out_of_stock';
  if (totalStock <= reorderPoint) return 'low_stock';
  return 'in_stock';
}

function nextSequenceCode(db, table, column, prefix) {
  const year = new Date().getFullYear();
  const pattern = `${prefix}-${year}-%`;
  const row = db
    .prepare(
      `SELECT ${column} AS code FROM ${table} WHERE ${column} LIKE ? ORDER BY id DESC LIMIT 1`
    )
    .get(pattern);
  if (!row) {
    return `${prefix}-${year}-0001`;
  }
  const parts = String(row.code).split('-');
  const seq = Number(parts[parts.length - 1]) || 0;
  return `${prefix}-${year}-${String(seq + 1).padStart(4, '0')}`;
}

export function createInventoryService({ db, runInTransaction }) {
  function recordAudit({
    entityType,
    entityId = null,
    action,
    productId = null,
    locationId = null,
    quantityDelta = 0,
    balanceAfter = null,
    reference = '',
    summary,
    details = {},
    actor = 'Workspace User',
  }) {
    db.prepare(
      `INSERT INTO audit_logs
       (entity_type, entity_id, action, product_id, location_id, quantity_delta, balance_after, reference, summary, details, actor)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      entityType,
      entityId,
      action,
      productId,
      locationId,
      quantityDelta,
      balanceAfter,
      reference,
      summary,
      JSON.stringify(details),
      actor || 'Workspace User'
    );
  }

  function getProductStockBreakdown(productId) {
    return db
      .prepare(
        `SELECT l.id AS location_id, l.code AS location_code, l.name AS location_name,
                l.type AS location_type, COALESCE(sl.quantity, 0) AS quantity,
                sl.updated_at
         FROM locations l
         LEFT JOIN stock_levels sl ON sl.location_id = l.id AND sl.product_id = ?
         WHERE l.is_active = 1
         ORDER BY l.id ASC`
      )
      .all(productId);
  }

  function enrichProducts(rows) {
    if (rows.length === 0) return [];
    const stockRows = db
      .prepare(
        `SELECT sl.product_id, sl.location_id, l.code AS location_code,
                l.name AS location_name, l.type AS location_type, sl.quantity
         FROM stock_levels sl
         JOIN locations l ON l.id = sl.location_id
         ORDER BY l.id ASC`
      )
      .all();

    const byProduct = new Map();
    for (const s of stockRows) {
      if (!byProduct.has(s.product_id)) byProduct.set(s.product_id, []);
      byProduct.get(s.product_id).push(s);
    }

    return rows.map((p) => {
      const locations = byProduct.get(p.id) || [];
      const totalStock = Number(p.total_stock ?? 0);
      return {
        ...p,
        is_active: Boolean(p.is_active),
        total_stock: totalStock,
        inventory_value: Number((totalStock * p.unit_cost).toFixed(2)),
        stock_status: computeStockStatus(totalStock, p.reorder_point),
        stock_by_location: locations,
      };
    });
  }

  // ── DASHBOARD ─────────────────────────────────────────────────────────────
  function getDashboard() {
    const products = listProducts({});
    const activeProducts = products.filter((p) => p.is_active);
    const totalUnits = activeProducts.reduce((acc, p) => acc + p.total_stock, 0);
    const totalCostValue = Number(
      activeProducts
        .reduce((acc, p) => acc + p.total_stock * p.unit_cost, 0)
        .toFixed(2)
    );
    const totalRetailValue = Number(
      activeProducts
        .reduce((acc, p) => acc + p.total_stock * p.unit_price, 0)
        .toFixed(2)
    );

    const lowStockAlerts = activeProducts
      .filter((p) => p.stock_status !== 'in_stock')
      .sort((a, b) => {
        if (a.total_stock === 0 && b.total_stock > 0) return -1;
        if (b.total_stock === 0 && a.total_stock > 0) return 1;
        const ratioA = a.reorder_point > 0 ? a.total_stock / a.reorder_point : 1;
        const ratioB = b.reorder_point > 0 ? b.total_stock / b.reorder_point : 1;
        return ratioA - ratioB;
      });

    const openPoCount = db
      .prepare(
        `SELECT COUNT(*) AS count FROM purchase_orders WHERE status IN ('draft', 'ordered', 'partial')`
      )
      .get().count;

    const warehouseCount = db
      .prepare(`SELECT COUNT(*) AS count FROM locations WHERE is_active = 1`)
      .get().count;

    const supplierCount = db
      .prepare(`SELECT COUNT(*) AS count FROM suppliers`)
      .get().count;

    const categoryBreakdown = db
      .prepare(
        `SELECT c.id, c.name, c.color,
                COUNT(DISTINCT p.id) AS sku_count,
                COALESCE(SUM(sl.quantity), 0) AS total_units,
                ROUND(COALESCE(SUM(sl.quantity * p.unit_cost), 0), 2) AS total_value
         FROM categories c
         LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
         LEFT JOIN stock_levels sl ON sl.product_id = p.id
         GROUP BY c.id
         ORDER BY total_value DESC, c.name ASC`
      )
      .all();

    const locationBreakdown = db
      .prepare(
        `SELECT l.id, l.code, l.name, l.type,
                COUNT(DISTINCT CASE WHEN sl.quantity > 0 THEN sl.product_id END) AS sku_count,
                COALESCE(SUM(sl.quantity), 0) AS total_units,
                ROUND(COALESCE(SUM(sl.quantity * p.unit_cost), 0), 2) AS total_value
         FROM locations l
         LEFT JOIN stock_levels sl ON sl.location_id = l.id
         LEFT JOIN products p ON p.id = sl.product_id
         WHERE l.is_active = 1
         GROUP BY l.id
         ORDER BY total_units DESC, l.id ASC`
      )
      .all();

    const recentActivity = listAuditLogs({ limit: 10 }).items;

    return {
      kpis: {
        total_skus: activeProducts.length,
        total_units: totalUnits,
        total_cost_value: totalCostValue,
        total_retail_value: totalRetailValue,
        low_stock_count: activeProducts.filter((p) => p.stock_status === 'low_stock').length,
        out_of_stock_count: activeProducts.filter((p) => p.stock_status === 'out_of_stock').length,
        open_po_count: openPoCount,
        warehouse_count: warehouseCount,
        supplier_count: supplierCount,
      },
      low_stock_alerts: lowStockAlerts,
      category_breakdown: categoryBreakdown,
      location_breakdown: locationBreakdown,
      recent_activity: recentActivity,
    };
  }

  // ── PRODUCTS ──────────────────────────────────────────────────────────────
  function listProducts({ search = '', categoryId = '', supplierId = '', locationId = '', status = '' } = {}) {
    const where = [];
    const params = [];

    if (search.trim()) {
      const q = `%${search.trim()}%`;
      where.push('(p.sku LIKE ? OR p.name LIKE ? OR p.description LIKE ?)');
      params.push(q, q, q);
    }
    if (categoryId) {
      where.push('p.category_id = ?');
      params.push(Number(categoryId));
    }
    if (supplierId) {
      where.push('p.supplier_id = ?');
      params.push(Number(supplierId));
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT p.*,
                c.name AS category_name,
                c.color AS category_color,
                s.name AS supplier_name,
                COALESCE((SELECT SUM(sl.quantity) FROM stock_levels sl WHERE sl.product_id = p.id), 0) AS total_stock
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         LEFT JOIN suppliers s ON s.id = p.supplier_id
         ${whereClause}
         ORDER BY p.updated_at DESC, p.id DESC`
      )
      .all(...params);

    let enriched = enrichProducts(rows);

    if (locationId) {
      const locNum = Number(locationId);
      enriched = enriched.filter((p) =>
        p.stock_by_location.some((l) => l.location_id === locNum && l.quantity > 0)
      );
    }
    if (status) {
      enriched = enriched.filter((p) => p.stock_status === status);
    }

    return enriched;
  }

  function getProduct(id) {
    const prodId = assertPositiveInt(id, 'Product ID');
    const row = db
      .prepare(
        `SELECT p.*,
                c.name AS category_name,
                c.color AS category_color,
                s.name AS supplier_name,
                COALESCE((SELECT SUM(sl.quantity) FROM stock_levels sl WHERE sl.product_id = p.id), 0) AS total_stock
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         LEFT JOIN suppliers s ON s.id = p.supplier_id
         WHERE p.id = ?`
      )
      .get(prodId);

    if (!row) {
      throw new AppError('Product not found.', 404);
    }

    const locations = getProductStockBreakdown(prodId);
    const recentLogs = listAuditLogs({ productId: prodId, limit: 20 }).items;

    return {
      ...row,
      is_active: Boolean(row.is_active),
      total_stock: Number(row.total_stock ?? 0),
      inventory_value: Number((Number(row.total_stock ?? 0) * row.unit_cost).toFixed(2)),
      stock_status: computeStockStatus(Number(row.total_stock ?? 0), row.reorder_point),
      stock_by_location: locations,
      recent_logs: recentLogs,
    };
  }

  function createProduct(payload) {
    const sku = String(payload.sku || '').trim().toUpperCase();
    const name = String(payload.name || '').trim();
    if (!sku) throw new AppError('SKU is required.', 400);
    if (!name) throw new AppError('Product name is required.', 400);

    const description = String(payload.description || '').trim();
    const categoryId = payload.category_id ? assertPositiveInt(payload.category_id, 'Category') : null;
    const supplierId = payload.supplier_id ? assertPositiveInt(payload.supplier_id, 'Supplier') : null;
    const unit = String(payload.unit || 'pcs').trim() || 'pcs';
    const unitCost = assertNonNegativeNumber(payload.unit_cost, 'Unit cost', 0);
    const unitPrice = assertNonNegativeNumber(payload.unit_price, 'Unit price', 0);
    const reorderPoint = assertNonNegativeInt(payload.reorder_point, 'Reorder point', 10);
    const reorderQuantity = assertNonNegativeInt(payload.reorder_quantity, 'Reorder quantity', 25);
    const initialQty = assertNonNegativeInt(payload.initial_quantity, 'Initial quantity', 0);
    const initialLocationId = payload.location_id
      ? assertPositiveInt(payload.location_id, 'Initial location')
      : null;

    if (initialQty > 0 && !initialLocationId) {
      throw new AppError('Select a warehouse/location for initial stock quantity.', 400);
    }

    const createdId = runInTransaction(() => {
      let info;
      try {
        info = db
          .prepare(
            `INSERT INTO products
             (sku, name, description, category_id, supplier_id, unit, unit_cost, unit_price, reorder_point, reorder_quantity)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            sku,
            name,
            description,
            categoryId,
            supplierId,
            unit,
            unitCost,
            unitPrice,
            reorderPoint,
            reorderQuantity
          );
      } catch (err) {
        if (String(err.message).includes('UNIQUE constraint failed: products.sku')) {
          throw new AppError(`SKU "${sku}" already exists.`, 409);
        }
        throw err;
      }

      const productId = Number(info.lastInsertRowid);

      if (initialLocationId) {
        const loc = db.prepare('SELECT id, code, name FROM locations WHERE id = ?').get(initialLocationId);
        if (!loc) throw new AppError('Selected initial location does not exist.', 404);
        db.prepare(
          `INSERT INTO stock_levels (product_id, location_id, quantity) VALUES (?, ?, ?)
           ON CONFLICT(product_id, location_id) DO UPDATE SET quantity = excluded.quantity, updated_at = datetime('now')`
        ).run(productId, initialLocationId, initialQty);

        if (initialQty > 0) {
          recordAudit({
            entityType: 'stock',
            entityId: productId,
            action: 'stock_in',
            productId,
            locationId: initialLocationId,
            quantityDelta: initialQty,
            balanceAfter: initialQty,
            reference: 'INIT',
            summary: `Initialized ${sku} with ${initialQty} ${unit} at ${loc.code}`,
            actor: payload.actor,
          });
        }
      }

      recordAudit({
        entityType: 'product',
        entityId: productId,
        action: 'create',
        productId,
        summary: `Created product ${sku} — ${name}`,
        details: { sku, name, unit_cost: unitCost, unit_price: unitPrice },
        actor: payload.actor,
      });

      return productId;
    });

    return getProduct(createdId);
  }

  function updateProduct(id, payload) {
    const prodId = assertPositiveInt(id, 'Product ID');
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(prodId);
    if (!existing) throw new AppError('Product not found.', 404);

    const sku = payload.sku !== undefined ? String(payload.sku).trim().toUpperCase() : existing.sku;
    const name = payload.name !== undefined ? String(payload.name).trim() : existing.name;
    if (!sku) throw new AppError('SKU cannot be empty.', 400);
    if (!name) throw new AppError('Product name cannot be empty.', 400);

    const description = payload.description !== undefined ? String(payload.description).trim() : existing.description;
    const categoryId =
      payload.category_id === null || payload.category_id === ''
        ? null
        : payload.category_id !== undefined
          ? assertPositiveInt(payload.category_id, 'Category')
          : existing.category_id;
    const supplierId =
      payload.supplier_id === null || payload.supplier_id === ''
        ? null
        : payload.supplier_id !== undefined
          ? assertPositiveInt(payload.supplier_id, 'Supplier')
          : existing.supplier_id;
    const unit = payload.unit !== undefined ? String(payload.unit).trim() || 'pcs' : existing.unit;
    const unitCost =
      payload.unit_cost !== undefined ? assertNonNegativeNumber(payload.unit_cost, 'Unit cost') : existing.unit_cost;
    const unitPrice =
      payload.unit_price !== undefined ? assertNonNegativeNumber(payload.unit_price, 'Unit price') : existing.unit_price;
    const reorderPoint =
      payload.reorder_point !== undefined
        ? assertNonNegativeInt(payload.reorder_point, 'Reorder point')
        : existing.reorder_point;
    const reorderQuantity =
      payload.reorder_quantity !== undefined
        ? assertNonNegativeInt(payload.reorder_quantity, 'Reorder quantity')
        : existing.reorder_quantity;
    const isActive = payload.is_active !== undefined ? (payload.is_active ? 1 : 0) : existing.is_active;

    runInTransaction(() => {
      try {
        db.prepare(
          `UPDATE products
           SET sku = ?, name = ?, description = ?, category_id = ?, supplier_id = ?,
               unit = ?, unit_cost = ?, unit_price = ?, reorder_point = ?, reorder_quantity = ?,
               is_active = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          sku,
          name,
          description,
          categoryId,
          supplierId,
          unit,
          unitCost,
          unitPrice,
          reorderPoint,
          reorderQuantity,
          isActive,
          prodId
        );
      } catch (err) {
        if (String(err.message).includes('UNIQUE constraint failed: products.sku')) {
          throw new AppError(`SKU "${sku}" already exists.`, 409);
        }
        throw err;
      }

      recordAudit({
        entityType: 'product',
        entityId: prodId,
        action: 'update',
        productId: prodId,
        summary: `Updated product ${sku} — ${name}`,
        actor: payload.actor,
      });
    });

    return getProduct(prodId);
  }

  function deleteProduct(id, { actor = 'Workspace User' } = {}) {
    const prodId = assertPositiveInt(id, 'Product ID');
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(prodId);
    if (!existing) throw new AppError('Product not found.', 404);

    const poRef = db
      .prepare('SELECT COUNT(*) AS count FROM purchase_order_items WHERE product_id = ?')
      .get(prodId).count;
    const trfRef = db
      .prepare('SELECT COUNT(*) AS count FROM warehouse_transfers WHERE product_id = ?')
      .get(prodId).count;

    if (poRef > 0 || trfRef > 0) {
      throw new AppError(
        `Cannot delete ${existing.sku} because it has linked purchase orders or warehouse transfers. Archive it instead by marking it inactive.`,
        409
      );
    }

    runInTransaction(() => {
      db.prepare('DELETE FROM products WHERE id = ?').run(prodId);
      recordAudit({
        entityType: 'product',
        entityId: prodId,
        action: 'delete',
        summary: `Deleted product ${existing.sku} — ${existing.name}`,
        actor,
      });
    });

    return { deleted: true, id: prodId };
  }

  // ── STOCK ADJUSTMENTS ─────────────────────────────────────────────────────
  function adjustStock({
    product_id,
    location_id,
    mode,
    quantity,
    reference = '',
    reason = '',
    actor = 'Workspace User',
  }) {
    const productId = assertPositiveInt(product_id, 'Product');
    const locationId = assertPositiveInt(location_id, 'Location');
    if (!['in', 'out', 'set'].includes(mode)) {
      throw new AppError('Adjustment mode must be "in", "out", or "set".', 400);
    }

    const qty =
      mode === 'set'
        ? assertNonNegativeInt(quantity, 'Quantity')
        : assertPositiveInt(quantity, 'Quantity');

    const product = db.prepare('SELECT id, sku, name, unit FROM products WHERE id = ?').get(productId);
    if (!product) throw new AppError('Product not found.', 404);

    const location = db.prepare('SELECT id, code, name FROM locations WHERE id = ?').get(locationId);
    if (!location) throw new AppError('Location not found.', 404);

    return runInTransaction(() => {
      const currentRow = db
        .prepare('SELECT quantity FROM stock_levels WHERE product_id = ? AND location_id = ?')
        .get(productId, locationId);
      const currentQty = currentRow ? currentRow.quantity : 0;

      let nextQty;
      let delta;
      let action;
      if (mode === 'in') {
        nextQty = currentQty + qty;
        delta = qty;
        action = 'stock_in';
      } else if (mode === 'out') {
        if (currentQty < qty) {
          throw new AppError(
            `Insufficient stock at ${location.code}. Available: ${currentQty} ${product.unit}, requested out: ${qty}.`,
            400
          );
        }
        nextQty = currentQty - qty;
        delta = -qty;
        action = 'stock_out';
      } else {
        nextQty = qty;
        delta = qty - currentQty;
        action = 'stock_adjust';
      }

      db.prepare(
        `INSERT INTO stock_levels (product_id, location_id, quantity, updated_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(product_id, location_id) DO UPDATE
         SET quantity = excluded.quantity, updated_at = datetime('now')`
      ).run(productId, locationId, nextQty);

      db.prepare(`UPDATE products SET updated_at = datetime('now') WHERE id = ?`).run(productId);

      const actionText =
        mode === 'in'
          ? `Stock In +${qty}`
          : mode === 'out'
            ? `Stock Out -${qty}`
            : `Stock Set to ${nextQty} (${delta >= 0 ? '+' : ''}${delta})`;

      const refText = String(reference || '').trim();
      const reasonText = String(reason || '').trim();
      const summary = `${actionText} ${product.unit} of ${product.sku} at ${location.code}${reasonText ? ` — ${reasonText}` : ''}`;

      recordAudit({
        entityType: 'stock',
        entityId: productId,
        action,
        productId,
        locationId,
        quantityDelta: delta,
        balanceAfter: nextQty,
        reference: refText,
        summary,
        details: { previous: currentQty, next: nextQty, reason: reasonText },
        actor,
      });

      return {
        product_id: productId,
        location_id: locationId,
        previous_quantity: currentQty,
        quantity: nextQty,
        delta,
      };
    });
  }

  // ── WAREHOUSE TRANSFERS ───────────────────────────────────────────────────
  function listTransfers({ productId = '', locationId = '' } = {}) {
    const where = [];
    const params = [];
    if (productId) {
      where.push('wt.product_id = ?');
      params.push(Number(productId));
    }
    if (locationId) {
      where.push('(wt.from_location_id = ? OR wt.to_location_id = ?)');
      params.push(Number(locationId), Number(locationId));
    }
    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    return db
      .prepare(
        `SELECT wt.*,
                p.sku, p.name AS product_name, p.unit,
                fl.code AS from_code, fl.name AS from_name,
                tl.code AS to_code, tl.name AS to_name
         FROM warehouse_transfers wt
         JOIN products p ON p.id = wt.product_id
         JOIN locations fl ON fl.id = wt.from_location_id
         JOIN locations tl ON tl.id = wt.to_location_id
         ${whereClause}
         ORDER BY wt.created_at DESC, wt.id DESC`
      )
      .all(...params);
  }

  function createTransfer({
    product_id,
    from_location_id,
    to_location_id,
    quantity,
    notes = '',
    performed_by = 'Workspace User',
  }) {
    const productId = assertPositiveInt(product_id, 'Product');
    const fromId = assertPositiveInt(from_location_id, 'Source warehouse');
    const toId = assertPositiveInt(to_location_id, 'Destination warehouse');
    const qty = assertPositiveInt(quantity, 'Transfer quantity');

    if (fromId === toId) {
      throw new AppError('Source and destination locations must be different.', 400);
    }

    const product = db.prepare('SELECT id, sku, name, unit FROM products WHERE id = ?').get(productId);
    if (!product) throw new AppError('Product not found.', 404);
    const fromLoc = db.prepare('SELECT id, code, name FROM locations WHERE id = ?').get(fromId);
    const toLoc = db.prepare('SELECT id, code, name FROM locations WHERE id = ?').get(toId);
    if (!fromLoc || !toLoc) throw new AppError('Warehouse/location not found.', 404);

    return runInTransaction(() => {
      const fromRow = db
        .prepare('SELECT quantity FROM stock_levels WHERE product_id = ? AND location_id = ?')
        .get(productId, fromId);
      const fromAvailable = fromRow ? fromRow.quantity : 0;

      if (fromAvailable < qty) {
        throw new AppError(
          `Insufficient stock in ${fromLoc.code}. Available: ${fromAvailable} ${product.unit}, requested: ${qty}.`,
          400
        );
      }

      const toRow = db
        .prepare('SELECT quantity FROM stock_levels WHERE product_id = ? AND location_id = ?')
        .get(productId, toId);
      const toBefore = toRow ? toRow.quantity : 0;
      const fromAfter = fromAvailable - qty;
      const toAfter = toBefore + qty;

      db.prepare(
        `UPDATE stock_levels SET quantity = ?, updated_at = datetime('now')
         WHERE product_id = ? AND location_id = ?`
      ).run(fromAfter, productId, fromId);

      db.prepare(
        `INSERT INTO stock_levels (product_id, location_id, quantity, updated_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(product_id, location_id) DO UPDATE
         SET quantity = excluded.quantity, updated_at = datetime('now')`
      ).run(productId, toId, toAfter);

      const refCode = nextSequenceCode(db, 'warehouse_transfers', 'reference_code', 'TRF');
      const cleanNotes = String(notes || '').trim();
      const actor = String(performed_by || 'Workspace User').trim() || 'Workspace User';

      const info = db
        .prepare(
          `INSERT INTO warehouse_transfers
           (reference_code, product_id, from_location_id, to_location_id, quantity, status, notes, performed_by)
           VALUES (?, ?, ?, ?, ?, 'completed', ?, ?)`
        )
        .run(refCode, productId, fromId, toId, qty, cleanNotes, actor);

      const transferId = Number(info.lastInsertRowid);

      recordAudit({
        entityType: 'transfer',
        entityId: transferId,
        action: 'transfer',
        productId,
        locationId: toId,
        quantityDelta: qty,
        balanceAfter: toAfter,
        reference: refCode,
        summary: `Transferred ${qty} ${product.unit} of ${product.sku} from ${fromLoc.code} to ${toLoc.code}`,
        details: {
          from_location_id: fromId,
          from_code: fromLoc.code,
          from_after: fromAfter,
          to_location_id: toId,
          to_code: toLoc.code,
          to_after: toAfter,
          notes: cleanNotes,
        },
        actor,
      });

      return db
        .prepare(
          `SELECT wt.*,
                  p.sku, p.name AS product_name, p.unit,
                  fl.code AS from_code, fl.name AS from_name,
                  tl.code AS to_code, tl.name AS to_name
           FROM warehouse_transfers wt
           JOIN products p ON p.id = wt.product_id
           JOIN locations fl ON fl.id = wt.from_location_id
           JOIN locations tl ON tl.id = wt.to_location_id
           WHERE wt.id = ?`
        )
        .get(transferId);
    });
  }

  // ── CATEGORIES ────────────────────────────────────────────────────────────
  function listCategories() {
    return db
      .prepare(
        `SELECT c.*, COUNT(p.id) AS product_count
         FROM categories c
         LEFT JOIN products p ON p.category_id = c.id
         GROUP BY c.id
         ORDER BY c.name ASC`
      )
      .all();
  }

  function createCategory({ name, description = '', color = '#2563eb' }) {
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new AppError('Category name is required.', 400);
    try {
      const info = db
        .prepare('INSERT INTO categories (name, description, color) VALUES (?, ?, ?)')
        .run(cleanName, String(description || '').trim(), color || '#2563eb');
      return db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(info.lastInsertRowid));
    } catch (err) {
      if (String(err.message).includes('UNIQUE constraint failed')) {
        throw new AppError(`Category "${cleanName}" already exists.`, 409);
      }
      throw err;
    }
  }

  function deleteCategory(id) {
    const catId = assertPositiveInt(id, 'Category ID');
    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(catId);
    if (!existing) throw new AppError('Category not found.', 404);
    db.prepare('DELETE FROM categories WHERE id = ?').run(catId);
    return { deleted: true, id: catId };
  }

  // ── LOCATIONS / WAREHOUSES ────────────────────────────────────────────────
  function listLocations() {
    return db
      .prepare(
        `SELECT l.*,
                COUNT(DISTINCT CASE WHEN sl.quantity > 0 THEN sl.product_id END) AS sku_count,
                COALESCE(SUM(sl.quantity), 0) AS total_units,
                ROUND(COALESCE(SUM(sl.quantity * p.unit_cost), 0), 2) AS total_value
         FROM locations l
         LEFT JOIN stock_levels sl ON sl.location_id = l.id
         LEFT JOIN products p ON p.id = sl.product_id
         GROUP BY l.id
         ORDER BY l.id ASC`
      )
      .all()
      .map((l) => ({ ...l, is_active: Boolean(l.is_active) }));
  }

  function createLocation({ code, name, type = 'warehouse', address = '', actor = 'Workspace User' }) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const cleanName = String(name || '').trim();
    if (!cleanCode) throw new AppError('Location code is required.', 400);
    if (!cleanName) throw new AppError('Location name is required.', 400);
    if (!['warehouse', 'store', 'staging'].includes(type)) {
      throw new AppError('Type must be warehouse, store, or staging.', 400);
    }

    return runInTransaction(() => {
      let info;
      try {
        info = db
          .prepare('INSERT INTO locations (code, name, type, address) VALUES (?, ?, ?, ?)')
          .run(cleanCode, cleanName, type, String(address || '').trim());
      } catch (err) {
        if (String(err.message).includes('UNIQUE constraint failed')) {
          throw new AppError(`Location code "${cleanCode}" already exists.`, 409);
        }
        throw err;
      }

      const locId = Number(info.lastInsertRowid);
      recordAudit({
        entityType: 'location',
        entityId: locId,
        action: 'create',
        locationId: locId,
        summary: `Added location ${cleanCode} — ${cleanName}`,
        actor,
      });

      return db.prepare('SELECT * FROM locations WHERE id = ?').get(locId);
    });
  }

  function updateLocation(id, payload) {
    const locId = assertPositiveInt(id, 'Location ID');
    const existing = db.prepare('SELECT * FROM locations WHERE id = ?').get(locId);
    if (!existing) throw new AppError('Location not found.', 404);

    const code = payload.code !== undefined ? String(payload.code).trim().toUpperCase() : existing.code;
    const name = payload.name !== undefined ? String(payload.name).trim() : existing.name;
    const type = payload.type !== undefined ? payload.type : existing.type;
    const address = payload.address !== undefined ? String(payload.address).trim() : existing.address;
    const isActive = payload.is_active !== undefined ? (payload.is_active ? 1 : 0) : existing.is_active;

    if (!code || !name) throw new AppError('Location code and name are required.', 400);
    if (!['warehouse', 'store', 'staging'].includes(type)) {
      throw new AppError('Type must be warehouse, store, or staging.', 400);
    }

    try {
      db.prepare(
        'UPDATE locations SET code = ?, name = ?, type = ?, address = ?, is_active = ? WHERE id = ?'
      ).run(code, name, type, address, isActive, locId);
    } catch (err) {
      if (String(err.message).includes('UNIQUE constraint failed')) {
        throw new AppError(`Location code "${code}" already exists.`, 409);
      }
      throw err;
    }

    return db.prepare('SELECT * FROM locations WHERE id = ?').get(locId);
  }

  function getStockMatrix() {
    const locations = db
      .prepare('SELECT id, code, name, type FROM locations WHERE is_active = 1 ORDER BY id ASC')
      .all();
    const products = listProducts({});
    return { locations, products };
  }

  // ── SUPPLIERS ─────────────────────────────────────────────────────────────
  function listSuppliers({ search = '' } = {}) {
    const where = search.trim()
      ? 'WHERE s.name LIKE ? OR s.contact_name LIKE ? OR s.email LIKE ?'
      : '';
    const q = `%${search.trim()}%`;
    const params = search.trim() ? [q, q, q] : [];
    return db
      .prepare(
        `SELECT s.*,
                COUNT(DISTINCT p.id) AS product_count,
                COUNT(DISTINCT CASE WHEN po.status IN ('draft', 'ordered', 'partial') THEN po.id END) AS open_po_count
         FROM suppliers s
         LEFT JOIN products p ON p.supplier_id = s.id
         LEFT JOIN purchase_orders po ON po.supplier_id = s.id
         ${where}
         GROUP BY s.id
         ORDER BY s.name ASC`
      )
      .all(...params);
  }

  function createSupplier(payload) {
    const name = String(payload.name || '').trim();
    if (!name) throw new AppError('Supplier name is required.', 400);
    const leadTimeDays = assertNonNegativeInt(payload.lead_time_days, 'Lead time days', 7);

    return runInTransaction(() => {
      let info;
      try {
        info = db
          .prepare(
            `INSERT INTO suppliers (name, contact_name, email, phone, address, lead_time_days, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            name,
            String(payload.contact_name || '').trim(),
            String(payload.email || '').trim(),
            String(payload.phone || '').trim(),
            String(payload.address || '').trim(),
            leadTimeDays,
            String(payload.notes || '').trim()
          );
      } catch (err) {
        if (String(err.message).includes('UNIQUE constraint failed')) {
          throw new AppError(`Supplier "${name}" already exists.`, 409);
        }
        throw err;
      }

      const supId = Number(info.lastInsertRowid);
      recordAudit({
        entityType: 'supplier',
        entityId: supId,
        action: 'create',
        summary: `Added supplier ${name}`,
        actor: payload.actor,
      });

      return db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supId);
    });
  }

  function updateSupplier(id, payload) {
    const supId = assertPositiveInt(id, 'Supplier ID');
    const existing = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supId);
    if (!existing) throw new AppError('Supplier not found.', 404);

    const name = payload.name !== undefined ? String(payload.name).trim() : existing.name;
    if (!name) throw new AppError('Supplier name cannot be empty.', 400);
    const leadTimeDays =
      payload.lead_time_days !== undefined
        ? assertNonNegativeInt(payload.lead_time_days, 'Lead time days')
        : existing.lead_time_days;

    try {
      db.prepare(
        `UPDATE suppliers
         SET name = ?, contact_name = ?, email = ?, phone = ?, address = ?, lead_time_days = ?, notes = ?
         WHERE id = ?`
      ).run(
        name,
        payload.contact_name !== undefined ? String(payload.contact_name).trim() : existing.contact_name,
        payload.email !== undefined ? String(payload.email).trim() : existing.email,
        payload.phone !== undefined ? String(payload.phone).trim() : existing.phone,
        payload.address !== undefined ? String(payload.address).trim() : existing.address,
        leadTimeDays,
        payload.notes !== undefined ? String(payload.notes).trim() : existing.notes,
        supId
      );
    } catch (err) {
      if (String(err.message).includes('UNIQUE constraint failed')) {
        throw new AppError(`Supplier "${name}" already exists.`, 409);
      }
      throw err;
    }

    return db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supId);
  }

  function deleteSupplier(id, { actor = 'Workspace User' } = {}) {
    const supId = assertPositiveInt(id, 'Supplier ID');
    const existing = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supId);
    if (!existing) throw new AppError('Supplier not found.', 404);

    const poCount = db
      .prepare('SELECT COUNT(*) AS count FROM purchase_orders WHERE supplier_id = ?')
      .get(supId).count;
    if (poCount > 0) {
      throw new AppError(
        `Cannot delete ${existing.name} because it has existing purchase orders.`,
        409
      );
    }

    runInTransaction(() => {
      db.prepare('DELETE FROM suppliers WHERE id = ?').run(supId);
      recordAudit({
        entityType: 'supplier',
        entityId: supId,
        action: 'delete',
        summary: `Deleted supplier ${existing.name}`,
        actor,
      });
    });

    return { deleted: true, id: supId };
  }

  // ── PURCHASE ORDERS ───────────────────────────────────────────────────────
  function listPurchaseOrders({ status = '', supplierId = '' } = {}) {
    const where = [];
    const params = [];
    if (status) {
      where.push('po.status = ?');
      params.push(status);
    }
    if (supplierId) {
      where.push('po.supplier_id = ?');
      params.push(Number(supplierId));
    }
    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    return db
      .prepare(
        `SELECT po.*,
                s.name AS supplier_name,
                l.code AS destination_code,
                l.name AS destination_name,
                COUNT(poi.id) AS item_count,
                COALESCE(SUM(poi.quantity_ordered), 0) AS total_ordered,
                COALESCE(SUM(poi.quantity_received), 0) AS total_received,
                ROUND(COALESCE(SUM(poi.quantity_ordered * poi.unit_cost), 0), 2) AS total_cost
         FROM purchase_orders po
         JOIN suppliers s ON s.id = po.supplier_id
         JOIN locations l ON l.id = po.destination_location_id
         LEFT JOIN purchase_order_items poi ON poi.purchase_order_id = po.id
         ${whereClause}
         GROUP BY po.id
         ORDER BY po.created_at DESC, po.id DESC`
      )
      .all(...params);
  }

  function getPurchaseOrder(id) {
    const poId = assertPositiveInt(id, 'Purchase Order ID');
    const header = db
      .prepare(
        `SELECT po.*,
                s.name AS supplier_name, s.email AS supplier_email, s.contact_name AS supplier_contact,
                l.code AS destination_code, l.name AS destination_name
         FROM purchase_orders po
         JOIN suppliers s ON s.id = po.supplier_id
         JOIN locations l ON l.id = po.destination_location_id
         WHERE po.id = ?`
      )
      .get(poId);
    if (!header) throw new AppError('Purchase order not found.', 404);

    const items = db
      .prepare(
        `SELECT poi.*, p.sku, p.name AS product_name, p.unit
         FROM purchase_order_items poi
         JOIN products p ON p.id = poi.product_id
         WHERE poi.purchase_order_id = ?
         ORDER BY poi.id ASC`
      )
      .all(poId);

    const totalCost = Number(
      items.reduce((sum, item) => sum + item.quantity_ordered * item.unit_cost, 0).toFixed(2)
    );

    return {
      ...header,
      total_cost: totalCost,
      items,
    };
  }

  function createPurchaseOrder({
    supplier_id,
    destination_location_id,
    expected_date = '',
    notes = '',
    status = 'ordered',
    items = [],
    actor = 'Workspace User',
  }) {
    const supplierId = assertPositiveInt(supplier_id, 'Supplier');
    const destId = assertPositiveInt(destination_location_id, 'Destination location');
    if (!['draft', 'ordered'].includes(status)) {
      throw new AppError('Initial purchase order status must be draft or ordered.', 400);
    }
    if (!Array.isArray(items) || items.length === 0) {
      throw new AppError('Purchase order must contain at least one line item.', 400);
    }

    const supplier = db.prepare('SELECT id, name FROM suppliers WHERE id = ?').get(supplierId);
    if (!supplier) throw new AppError('Supplier not found.', 404);
    const dest = db.prepare('SELECT id, code, name FROM locations WHERE id = ?').get(destId);
    if (!dest) throw new AppError('Destination warehouse not found.', 404);

    const poId = runInTransaction(() => {
      const poNumber = nextSequenceCode(db, 'purchase_orders', 'po_number', 'PO');
      const orderedAt = status === 'ordered' ? new Date().toISOString().replace('T', ' ').slice(0, 19) : '';

      const info = db
        .prepare(
          `INSERT INTO purchase_orders
           (po_number, supplier_id, destination_location_id, status, expected_date, notes, ordered_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          poNumber,
          supplierId,
          destId,
          status,
          String(expected_date || '').trim(),
          String(notes || '').trim(),
          orderedAt
        );

      const createdPoId = Number(info.lastInsertRowid);
      const insertItem = db.prepare(
        `INSERT INTO purchase_order_items (purchase_order_id, product_id, quantity_ordered, unit_cost)
         VALUES (?, ?, ?, ?)`
      );

      for (const rawItem of items) {
        const prodId = assertPositiveInt(rawItem.product_id, 'Line item product');
        const qtyOrdered = assertPositiveInt(rawItem.quantity_ordered, 'Quantity ordered');
        const product = db.prepare('SELECT id, unit_cost FROM products WHERE id = ?').get(prodId);
        if (!product) throw new AppError(`Product ID ${prodId} not found.`, 404);
        const unitCost =
          rawItem.unit_cost !== undefined && rawItem.unit_cost !== ''
            ? assertNonNegativeNumber(rawItem.unit_cost, 'Unit cost')
            : product.unit_cost;
        insertItem.run(createdPoId, prodId, qtyOrdered, unitCost);
      }

      recordAudit({
        entityType: 'purchase_order',
        entityId: createdPoId,
        action: status === 'ordered' ? 'po_ordered' : 'create',
        locationId: destId,
        reference: poNumber,
        summary: `${status === 'ordered' ? 'Placed' : 'Drafted'} ${poNumber} with ${supplier.name} (${items.length} item${items.length === 1 ? '' : 's'}) -> ${dest.code}`,
        actor,
      });

      return createdPoId;
    });

    return getPurchaseOrder(poId);
  }

  function updatePurchaseOrderStatus(id, { status, actor = 'Workspace User' }) {
    const poId = assertPositiveInt(id, 'Purchase Order ID');
    const po = getPurchaseOrder(poId);

    if (status === 'ordered') {
      if (po.status !== 'draft') {
        throw new AppError('Only draft purchase orders can be marked as ordered.', 400);
      }
      runInTransaction(() => {
        db.prepare(
          `UPDATE purchase_orders SET status = 'ordered', ordered_at = datetime('now') WHERE id = ?`
        ).run(poId);
        recordAudit({
          entityType: 'purchase_order',
          entityId: poId,
          action: 'po_ordered',
          locationId: po.destination_location_id,
          reference: po.po_number,
          summary: `Marked ${po.po_number} as ordered with ${po.supplier_name}`,
          actor,
        });
      });
    } else if (status === 'cancelled') {
      if (['received', 'partial', 'cancelled'].includes(po.status)) {
        throw new AppError(`Cannot cancel a purchase order with status "${po.status}".`, 400);
      }
      runInTransaction(() => {
        db.prepare(`UPDATE purchase_orders SET status = 'cancelled' WHERE id = ?`).run(poId);
        recordAudit({
          entityType: 'purchase_order',
          entityId: poId,
          action: 'po_cancelled',
          locationId: po.destination_location_id,
          reference: po.po_number,
          summary: `Cancelled purchase order ${po.po_number}`,
          actor,
        });
      });
    } else {
      throw new AppError('Supported status transitions: "ordered" or "cancelled".', 400);
    }

    return getPurchaseOrder(poId);
  }

  function receivePurchaseOrder(id, { items = [], actor = 'Workspace User' }) {
    const poId = assertPositiveInt(id, 'Purchase Order ID');
    const po = getPurchaseOrder(poId);

    if (!['ordered', 'partial'].includes(po.status)) {
      throw new AppError(
        `Purchase order ${po.po_number} must be in "ordered" or "partial" status to receive items (current: "${po.status}").`,
        400
      );
    }

    const receiptLines =
      Array.isArray(items) && items.length > 0
        ? items
        : po.items
            .filter((i) => i.quantity_ordered - i.quantity_received > 0)
            .map((i) => ({
              purchase_order_item_id: i.id,
              quantity_received: i.quantity_ordered - i.quantity_received,
            }));

    if (receiptLines.length === 0) {
      throw new AppError('No remaining items to receive on this purchase order.', 400);
    }

    runInTransaction(() => {
      let anyReceived = false;

      for (const line of receiptLines) {
        const lineId = assertPositiveInt(line.purchase_order_item_id, 'PO line item ID');
        const qtyNow = assertNonNegativeInt(line.quantity_received, 'Received quantity', 0);
        if (qtyNow === 0) continue;

        const poItem = po.items.find((i) => i.id === lineId);
        if (!poItem) {
          throw new AppError(`Line item ${lineId} does not belong to ${po.po_number}.`, 400);
        }

        const remaining = poItem.quantity_ordered - poItem.quantity_received;
        if (qtyNow > remaining) {
          throw new AppError(
            `Cannot receive ${qtyNow} of ${poItem.sku}; only ${remaining} remaining on ${po.po_number}.`,
            400
          );
        }

        anyReceived = true;
        const newReceived = poItem.quantity_received + qtyNow;

        db.prepare('UPDATE purchase_order_items SET quantity_received = ? WHERE id = ?').run(
          newReceived,
          lineId
        );

        const existingStock = db
          .prepare('SELECT quantity FROM stock_levels WHERE product_id = ? AND location_id = ?')
          .get(poItem.product_id, po.destination_location_id);
        const nextStock = (existingStock ? existingStock.quantity : 0) + qtyNow;

        db.prepare(
          `INSERT INTO stock_levels (product_id, location_id, quantity, updated_at)
           VALUES (?, ?, ?, datetime('now'))
           ON CONFLICT(product_id, location_id) DO UPDATE
           SET quantity = excluded.quantity, updated_at = datetime('now')`
        ).run(poItem.product_id, po.destination_location_id, nextStock);

        db.prepare(`UPDATE products SET updated_at = datetime('now') WHERE id = ?`).run(
          poItem.product_id
        );

        recordAudit({
          entityType: 'purchase_order',
          entityId: poId,
          action: 'po_received',
          productId: poItem.product_id,
          locationId: po.destination_location_id,
          quantityDelta: qtyNow,
          balanceAfter: nextStock,
          reference: po.po_number,
          summary: `Received ${qtyNow} ${poItem.unit} of ${poItem.sku} from ${po.po_number} into ${po.destination_code}`,
          actor,
        });
      }

      if (!anyReceived) {
        throw new AppError('Enter at least one positive quantity to receive.', 400);
      }

      const updatedItems = db
        .prepare('SELECT quantity_ordered, quantity_received FROM purchase_order_items WHERE purchase_order_id = ?')
        .all(poId);
      const allReceived = updatedItems.every((i) => i.quantity_received >= i.quantity_ordered);

      if (allReceived) {
        db.prepare(
          `UPDATE purchase_orders SET status = 'received', received_at = datetime('now') WHERE id = ?`
        ).run(poId);
      } else {
        db.prepare(`UPDATE purchase_orders SET status = 'partial' WHERE id = ?`).run(poId);
      }
    });

    return getPurchaseOrder(poId);
  }

  // ── AUDIT LOGS ────────────────────────────────────────────────────────────
  function listAuditLogs({
    entityType = '',
    action = '',
    locationId = '',
    productId = '',
    search = '',
    limit = 100,
    offset = 0,
  } = {}) {
    const where = [];
    const params = [];

    if (entityType) {
      where.push('a.entity_type = ?');
      params.push(entityType);
    }
    if (action) {
      where.push('a.action = ?');
      params.push(action);
    }
    if (locationId) {
      where.push('a.location_id = ?');
      params.push(Number(locationId));
    }
    if (productId) {
      where.push('a.product_id = ?');
      params.push(Number(productId));
    }
    if (search.trim()) {
      const q = `%${search.trim()}%`;
      where.push('(a.summary LIKE ? OR a.reference LIKE ? OR a.actor LIKE ? OR p.sku LIKE ?)');
      params.push(q, q, q, q);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const total = db
      .prepare(
        `SELECT COUNT(*) AS count
         FROM audit_logs a
         LEFT JOIN products p ON p.id = a.product_id
         ${whereClause}`
      )
      .get(...params).count;

    const items = db
      .prepare(
        `SELECT a.*,
                p.sku AS product_sku,
                p.name AS product_name,
                l.code AS location_code,
                l.name AS location_name
         FROM audit_logs a
         LEFT JOIN products p ON p.id = a.product_id
         LEFT JOIN locations l ON l.id = a.location_id
         ${whereClause}
         ORDER BY a.created_at DESC, a.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, safeLimit, safeOffset);

    return { items, total };
  }

  // ── CSV IMPORT & EXPORT ───────────────────────────────────────────────────
  function exportProductsCsv() {
    const products = listProducts({});
    const rows = products.map((p) => ({
      sku: p.sku,
      name: p.name,
      description: p.description,
      category: p.category_name || '',
      supplier: p.supplier_name || '',
      unit: p.unit,
      unit_cost: p.unit_cost,
      unit_price: p.unit_price,
      reorder_point: p.reorder_point,
      reorder_quantity: p.reorder_quantity,
      total_stock: p.total_stock,
      stock_status: p.stock_status,
      location_breakdown: p.stock_by_location
        .map((l) => `${l.location_code}:${l.quantity}`)
        .join('; '),
    }));

    return toCsv(
      [
        { key: 'sku', label: 'sku' },
        { key: 'name', label: 'name' },
        { key: 'description', label: 'description' },
        { key: 'category', label: 'category' },
        { key: 'supplier', label: 'supplier' },
        { key: 'unit', label: 'unit' },
        { key: 'unit_cost', label: 'unit_cost' },
        { key: 'unit_price', label: 'unit_price' },
        { key: 'reorder_point', label: 'reorder_point' },
        { key: 'reorder_quantity', label: 'reorder_quantity' },
        { key: 'total_stock', label: 'total_stock' },
        { key: 'stock_status', label: 'stock_status' },
        { key: 'location_breakdown', label: 'location_breakdown' },
      ],
      rows
    );
  }

  function exportAuditLogsCsv() {
    const { items } = listAuditLogs({ limit: 500 });
    return toCsv(
      [
        { key: 'created_at', label: 'timestamp' },
        { key: 'entity_type', label: 'entity_type' },
        { key: 'action', label: 'action' },
        { key: 'product_sku', label: 'sku' },
        { key: 'location_code', label: 'location_code' },
        { key: 'quantity_delta', label: 'quantity_delta' },
        { key: 'balance_after', label: 'balance_after' },
        { key: 'reference', label: 'reference' },
        { key: 'actor', label: 'actor' },
        { key: 'summary', label: 'summary' },
      ],
      items
    );
  }

  function importProductsCsv(csvText, { actor = 'CSV Importer' } = {}) {
    const { headers, rows } = parseCsv(csvText);
    if (headers.length === 0 || rows.length === 0) {
      throw new AppError('CSV file is empty or has no data rows.', 400);
    }
    if (!headers.includes('sku') || !headers.includes('name')) {
      throw new AppError('CSV must include "sku" and "name" header columns.', 400);
    }

    const summary = {
      total_rows: rows.length,
      created: 0,
      updated: 0,
      stock_updated: 0,
      errors: [],
    };

    runInTransaction(() => {
      const findCategory = db.prepare('SELECT id FROM categories WHERE LOWER(name) = LOWER(?)');
      const insertCategory = db.prepare('INSERT INTO categories (name) VALUES (?)');
      const findSupplier = db.prepare('SELECT id FROM suppliers WHERE LOWER(name) = LOWER(?)');
      const insertSupplier = db.prepare('INSERT INTO suppliers (name) VALUES (?)');
      const findLocation = db.prepare('SELECT id, code FROM locations WHERE LOWER(code) = LOWER(?)');
      const findProduct = db.prepare('SELECT * FROM products WHERE sku = ?');

      for (const row of rows) {
        const line = row.__line;
        try {
          const sku = String(row.sku || '').trim().toUpperCase();
          const name = String(row.name || '').trim();
          if (!sku || !name) {
            summary.errors.push({ line, message: 'Missing required sku or name.' });
            continue;
          }

          let categoryId = null;
          if (row.category) {
            const existingCat = findCategory.get(row.category);
            categoryId = existingCat
              ? existingCat.id
              : Number(insertCategory.run(row.category).lastInsertRowid);
          }

          let supplierId = null;
          if (row.supplier) {
            const existingSup = findSupplier.get(row.supplier);
            supplierId = existingSup
              ? existingSup.id
              : Number(insertSupplier.run(row.supplier).lastInsertRowid);
          }

          const unit = row.unit || 'pcs';
          const unitCost = assertNonNegativeNumber(row.unit_cost, 'unit_cost', 0);
          const unitPrice = assertNonNegativeNumber(row.unit_price, 'unit_price', 0);
          const reorderPoint = assertNonNegativeInt(row.reorder_point, 'reorder_point', 10);
          const reorderQuantity = assertNonNegativeInt(row.reorder_quantity, 'reorder_quantity', 25);

          const existingProd = findProduct.get(sku);
          let productId;

          if (existingProd) {
            productId = existingProd.id;
            db.prepare(
              `UPDATE products
               SET name = ?, description = ?,
                   category_id = COALESCE(?, category_id),
                   supplier_id = COALESCE(?, supplier_id),
                   unit = ?, unit_cost = ?, unit_price = ?,
                   reorder_point = ?, reorder_quantity = ?,
                   updated_at = datetime('now')
               WHERE id = ?`
            ).run(
              name,
              row.description ?? existingProd.description,
              categoryId,
              supplierId,
              unit,
              unitCost,
              unitPrice,
              reorderPoint,
              reorderQuantity,
              productId
            );
            summary.updated += 1;
          } else {
            const info = db
              .prepare(
                `INSERT INTO products
                 (sku, name, description, category_id, supplier_id, unit, unit_cost, unit_price, reorder_point, reorder_quantity)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
              )
              .run(
                sku,
                name,
                row.description || '',
                categoryId,
                supplierId,
                unit,
                unitCost,
                unitPrice,
                reorderPoint,
                reorderQuantity
              );
            productId = Number(info.lastInsertRowid);
            summary.created += 1;
          }

          if (row.location_code && row.quantity !== undefined && row.quantity !== '') {
            const loc = findLocation.get(row.location_code);
            if (!loc) {
              summary.errors.push({
                line,
                message: `Product ${sku} saved, but location_code "${row.location_code}" was not found.`,
              });
              continue;
            }
            const qty = assertNonNegativeInt(row.quantity, 'quantity', 0);
            db.prepare(
              `INSERT INTO stock_levels (product_id, location_id, quantity, updated_at)
               VALUES (?, ?, ?, datetime('now'))
               ON CONFLICT(product_id, location_id) DO UPDATE
               SET quantity = excluded.quantity, updated_at = datetime('now')`
            ).run(productId, loc.id, qty);
            summary.stock_updated += 1;
          }
        } catch (err) {
          summary.errors.push({ line, message: err.message });
        }
      }

      recordAudit({
        entityType: 'csv_import',
        action: 'import',
        reference: 'CSV',
        summary: `CSV Import: ${summary.created} created, ${summary.updated} updated, ${summary.stock_updated} stock levels set (${summary.errors.length} errors)`,
        details: summary,
        actor,
      });
    });

    return summary;
  }

  return {
    getDashboard,
    listProducts,
    getProduct,
    createProduct,
    updateProduct,
    deleteProduct,
    adjustStock,
    listTransfers,
    createTransfer,
    listCategories,
    createCategory,
    deleteCategory,
    listLocations,
    createLocation,
    updateLocation,
    getStockMatrix,
    listSuppliers,
    createSupplier,
    updateSupplier,
    deleteSupplier,
    listPurchaseOrders,
    getPurchaseOrder,
    createPurchaseOrder,
    updatePurchaseOrderStatus,
    receivePurchaseOrder,
    listAuditLogs,
    exportProductsCsv,
    exportAuditLogsCsv,
    importProductsCsv,
  };
}
