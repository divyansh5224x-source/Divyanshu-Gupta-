export function seedDatabase(db, runInTransaction) {
  const existing = db.prepare('SELECT COUNT(*) AS count FROM products').get();
  if (existing.count > 0) {
    return;
  }

  runInTransaction(() => {
    // 1. Categories
    const insertCategory = db.prepare(
      'INSERT INTO categories (name, description, color) VALUES (?, ?, ?)'
    );
    const categories = [
      ['Electronics', 'Monitors, peripherals, hubs, and hardware accessories', '#2563eb'],
      ['Networking', 'Switches, routers, patch cables, and access points', '#0d9488'],
      ['Packaging', 'Shipping cartons, thermal labels, tape, and void fill', '#d97706'],
      ['Office Supplies', 'Ergonomic mounts, desk mats, and workstation gear', '#7c3aed'],
      ['Safety & PPE', 'High-vis vests, anti-static straps, gloves, and kits', '#dc2626'],
    ];
    const catIds = {};
    for (const [name, desc, color] of categories) {
      const info = insertCategory.run(name, desc, color);
      catIds[name] = Number(info.lastInsertRowid);
    }

    // 2. Warehouses & Locations
    const insertLocation = db.prepare(
      'INSERT INTO locations (code, name, type, address) VALUES (?, ?, ?, ?)'
    );
    const locations = [
      ['WH-EAST', 'East Coast Fulfillment Hub', 'warehouse', '420 Logistics Way, Newark, NJ'],
      ['WH-WEST', 'West Coast Distribution Center', 'warehouse', '890 Harbor Blvd, Oakland, CA'],
      ['ST-MAIN', 'Downtown Flagship Store', 'store', '115 Market St, San Francisco, CA'],
      ['STG-QA', 'Inbound Receiving & QA Bay', 'staging', '422 Logistics Way, Bay 4, Newark, NJ'],
    ];
    const locIds = {};
    for (const [code, name, type, address] of locations) {
      const info = insertLocation.run(code, name, type, address);
      locIds[code] = Number(info.lastInsertRowid);
    }

    // 3. Suppliers
    const insertSupplier = db.prepare(
      `INSERT INTO suppliers (name, contact_name, email, phone, address, lead_time_days, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const suppliers = [
      ['Apex Precision Hardware', 'Elena Vance', 'orders@apexprecision.io', '+1-800-555-0142', '1200 Tech Park, Austin, TX', 5, 'Primary supplier for peripherals & docks'],
      ['Meridian Network Systems', 'Marcus Chen', 'sales@meridiannet.com', '+1-800-555-0188', '450 Fiber Ave, San Jose, CA', 7, 'Enterprise switches and Cat6a cabling'],
      ['PackRight Industrial Co.', 'Sarah Jenkins', 'supply@packright.co', '+1-800-555-0193', '780 Boxwood Rd, Columbus, OH', 3, 'Fast turnaround corrugated boxes & labels'],
      ['Vanguard Ergonomics Ltd.', 'David Ross', 'b2b@vanguardergo.com', '+1-800-555-0165', '310 Oak St, Portland, OR', 10, 'Heavy monitor arms and standing desk gear'],
    ];
    const supIds = {};
    for (const row of suppliers) {
      const info = insertSupplier.run(...row);
      supIds[row[0]] = Number(info.lastInsertRowid);
    }

    // 4. Products
    const insertProduct = db.prepare(
      `INSERT INTO products (sku, name, description, category_id, supplier_id, unit, unit_cost, unit_price, reorder_point, reorder_quantity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const products = [
      ['ELC-1001', 'ProView 27" 4K USB-C Monitor', 'IPS 4K display with 90W power delivery', 'Electronics', 'Apex Precision Hardware', 'pcs', 280.0, 429.0, 12, 20, { 'WH-EAST': 28, 'WH-WEST': 16, 'ST-MAIN': 6 }],
      ['ELC-1002', 'ThunderLink Dual-4K Dock', '14-port Thunderbolt 4 docking station', 'Electronics', 'Apex Precision Hardware', 'pcs', 145.0, 239.0, 15, 25, { 'WH-EAST': 7, 'WH-WEST': 4, 'ST-MAIN': 1 }],
      ['ELC-1003', 'MechType Wireless Keyboard', 'Low-profile tactile mechanical keyboard', 'Electronics', 'Apex Precision Hardware', 'pcs', 62.0, 119.0, 20, 40, { 'WH-EAST': 45, 'WH-WEST': 32, 'ST-MAIN': 14 }],
      ['ELC-1004', 'Precision Ergo Mouse M4', 'Wireless ergonomic mouse with MagWheel', 'Electronics', 'Apex Precision Hardware', 'pcs', 44.0, 89.0, 20, 30, { 'WH-EAST': 0, 'WH-WEST': 0, 'ST-MAIN': 0 }],
      ['NET-2001', 'CoreSwitch 24P PoE+ Managed', '24-port Gigabit PoE+ L2+ network switch', 'Networking', 'Meridian Network Systems', 'pcs', 310.0, 499.0, 8, 12, { 'WH-EAST': 11, 'WH-WEST': 5, 'STG-QA': 2 }],
      ['NET-2002', 'Cat6a Shielded Patch Cable 3m', '10GbE snagless braided patch cable (Blue)', 'Networking', 'Meridian Network Systems', 'pcs', 4.5, 12.0, 50, 150, { 'WH-EAST': 180, 'WH-WEST': 120, 'ST-MAIN': 25 }],
      ['NET-2003', 'WiFi-7 Tri-Band Access Point', 'Ceiling-mount enterprise access point', 'Networking', 'Meridian Network Systems', 'pcs', 165.0, 279.0, 10, 15, { 'WH-EAST': 4, 'WH-WEST': 2, 'ST-MAIN': 0 }],
      ['PKG-3001', 'Corrugated Mailer Box 14x10x6', 'Heavy-duty single-wall kraft shipping box', 'Packaging', 'PackRight Industrial Co.', 'box', 1.15, 2.5, 200, 500, { 'WH-EAST': 640, 'WH-WEST': 420, 'STG-QA': 80 }],
      ['PKG-3002', 'Thermal Shipping Labels 4x6 (Roll)', 'Direct thermal 500 labels per roll', 'Packaging', 'PackRight Industrial Co.', 'roll', 8.5, 16.0, 40, 100, { 'WH-EAST': 18, 'WH-WEST': 9, 'STG-QA': 4 }],
      ['PKG-3003', 'Reinforced Kraft Packing Tape', 'Water-activated 72mm tape, 6-pack', 'Packaging', 'PackRight Industrial Co.', 'pack', 19.0, 34.0, 25, 50, { 'WH-EAST': 52, 'WH-WEST': 38 }],
      ['OFF-4001', 'Dual Gas-Spring Monitor Arm', 'Supports two 17-32" displays up to 9kg each', 'Office Supplies', 'Vanguard Ergonomics Ltd.', 'pcs', 74.0, 139.0, 12, 20, { 'WH-EAST': 22, 'WH-WEST': 15, 'ST-MAIN': 4 }],
      ['OFF-4002', 'Acoustic Felt Desk Mat XL', '900x400mm charcoal wool-blend mat', 'Office Supplies', 'Vanguard Ergonomics Ltd.', 'pcs', 14.0, 32.0, 30, 60, { 'WH-EAST': 48, 'WH-WEST': 24, 'ST-MAIN': 12 }],
      ['SAF-5001', 'ESD Anti-Static Wrist Strap Kit', 'Grounded 6ft coiled cord with alligator clip', 'Safety & PPE', 'PackRight Industrial Co.', 'pcs', 5.2, 14.0, 30, 50, { 'WH-EAST': 14, 'WH-WEST': 6, 'STG-QA': 5 }],
      ['SAF-5002', 'Cut-Resistant Warehouse Gloves', 'ANSI A4 nitrile-coated grip gloves (Large)', 'Safety & PPE', 'PackRight Industrial Co.', 'pair', 6.8, 15.0, 40, 80, { 'WH-EAST': 65, 'WH-WEST': 44, 'STG-QA': 12 }],
    ];

    const insertStock = db.prepare(
      'INSERT INTO stock_levels (product_id, location_id, quantity) VALUES (?, ?, ?)'
    );
    const prodIds = {};
    for (const [sku, name, desc, cat, sup, unit, cost, price, rp, rq, stockMap] of products) {
      const info = insertProduct.run(sku, name, desc, catIds[cat], supIds[sup], unit, cost, price, rp, rq);
      const productId = Number(info.lastInsertRowid);
      prodIds[sku] = productId;
      for (const [locCode, qty] of Object.entries(stockMap)) {
        insertStock.run(productId, locIds[locCode], qty);
      }
    }

    // 5. Purchase Orders
    const insertPO = db.prepare(
      `INSERT INTO purchase_orders (po_number, supplier_id, destination_location_id, status, expected_date, notes, ordered_at, received_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertPOItem = db.prepare(
      `INSERT INTO purchase_order_items (purchase_order_id, product_id, quantity_ordered, quantity_received, unit_cost)
       VALUES (?, ?, ?, ?, ?)`
    );

    const po1 = insertPO.run(
      'PO-2026-0001',
      supIds['Apex Precision Hardware'],
      locIds['WH-EAST'],
      'ordered',
      '2026-12-16',
      'Urgent restock for zero-stock mice and low-stock docks',
      '2026-12-09 10:15:00',
      ''
    );
    insertPOItem.run(Number(po1.lastInsertRowid), prodIds['ELC-1004'], 40, 0, 44.0);
    insertPOItem.run(Number(po1.lastInsertRowid), prodIds['ELC-1002'], 25, 0, 145.0);

    const po2 = insertPO.run(
      'PO-2026-0002',
      supIds['Meridian Network Systems'],
      locIds['WH-WEST'],
      'partial',
      '2026-12-14',
      'Partial shipment arrived; remaining APs backordered',
      '2026-12-06 14:20:00',
      ''
    );
    insertPOItem.run(Number(po2.lastInsertRowid), prodIds['NET-2003'], 15, 5, 165.0);
    insertPOItem.run(Number(po2.lastInsertRowid), prodIds['NET-2001'], 10, 10, 310.0);

    const po3 = insertPO.run(
      'PO-2026-0003',
      supIds['PackRight Industrial Co.'],
      locIds['WH-EAST'],
      'received',
      '2026-12-08',
      'Monthly packaging replenishment',
      '2026-12-03 09:00:00',
      '2026-12-07 16:40:00'
    );
    insertPOItem.run(Number(po3.lastInsertRowid), prodIds['PKG-3001'], 500, 500, 1.15);
    insertPOItem.run(Number(po3.lastInsertRowid), prodIds['PKG-3003'], 50, 50, 19.0);

    // 6. Warehouse Transfers
    const insertTransfer = db.prepare(
      `INSERT INTO warehouse_transfers (reference_code, product_id, from_location_id, to_location_id, quantity, status, notes, performed_by, created_at)
       VALUES (?, ?, ?, ?, ?, 'completed', ?, ?, ?)`
    );
    insertTransfer.run(
      'TRF-2026-0001',
      prodIds['ELC-1001'],
      locIds['WH-EAST'],
      locIds['ST-MAIN'],
      4,
      'Replenished retail floor display stock',
      'Alex Rivera',
      '2026-12-08 11:30:00'
    );
    insertTransfer.run(
      'TRF-2026-0002',
      prodIds['NET-2002'],
      locIds['WH-EAST'],
      locIds['WH-WEST'],
      40,
      'Rebalanced Cat6a inventory for West Coast installs',
      'Alex Rivera',
      '2026-12-10 09:45:00'
    );

    // 7. Initial Audit Logs
    const insertAudit = db.prepare(
      `INSERT INTO audit_logs (entity_type, entity_id, action, product_id, location_id, quantity_delta, balance_after, reference, summary, actor, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertAudit.run('purchase_order', Number(po3.lastInsertRowid), 'po_received', prodIds['PKG-3001'], locIds['WH-EAST'], 500, 640, 'PO-2026-0003', 'Received 500 boxes of PKG-3001 into East Coast Fulfillment Hub', 'Warehouse Receiver', '2026-12-07 16:40:00');
    insertAudit.run('transfer', 1, 'transfer', prodIds['ELC-1001'], locIds['ST-MAIN'], 4, 6, 'TRF-2026-0001', 'Transferred 4 pcs of ELC-1001 from WH-EAST to ST-MAIN', 'Alex Rivera', '2026-12-08 11:30:00');
    insertAudit.run('purchase_order', Number(po1.lastInsertRowid), 'po_ordered', null, locIds['WH-EAST'], 0, null, 'PO-2026-0001', 'Placed PO-2026-0001 with Apex Precision Hardware (2 line items)', 'Workspace User', '2026-12-09 10:15:00');
    insertAudit.run('stock', prodIds['ELC-1004'], 'stock_out', prodIds['ELC-1004'], locIds['WH-EAST'], -18, 0, 'SO-8841', 'Fulfilled outbound order SO-8841 (18 pcs of ELC-1004)', 'Fulfillment Bot', '2026-12-09 15:20:00');
    insertAudit.run('transfer', 2, 'transfer', prodIds['NET-2002'], locIds['WH-WEST'], 40, 120, 'TRF-2026-0002', 'Transferred 40 pcs of NET-2002 from WH-EAST to WH-WEST', 'Alex Rivera', '2026-12-10 09:45:00');
  });
}
