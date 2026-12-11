import { Router } from 'express';

export function createApiRouter(service) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Dashboard
  router.get('/dashboard', (_req, res) => {
    res.json(service.getDashboard());
  });

  // Products
  router.get('/products', (req, res) => {
    const { search, categoryId, supplierId, locationId, status } = req.query;
    res.json(service.listProducts({ search, categoryId, supplierId, locationId, status }));
  });

  router.get('/products/:id', (req, res) => {
    res.json(service.getProduct(req.params.id));
  });

  router.post('/products', (req, res) => {
    const product = service.createProduct(req.body);
    res.status(201).json(product);
  });

  router.put('/products/:id', (req, res) => {
    const product = service.updateProduct(req.params.id, req.body);
    res.json(product);
  });

  router.delete('/products/:id', (req, res) => {
    res.json(service.deleteProduct(req.params.id));
  });

  // Stock Adjustments & Warehouse Transfers
  router.post('/stock/adjust', (req, res) => {
    const result = service.adjustStock(req.body);
    res.json(result);
  });

  router.get('/transfers', (req, res) => {
    const { productId, locationId } = req.query;
    res.json(service.listTransfers({ productId, locationId }));
  });

  router.post('/transfers', (req, res) => {
    const transfer = service.createTransfer(req.body);
    res.status(201).json(transfer);
  });

  // Categories
  router.get('/categories', (_req, res) => {
    res.json(service.listCategories());
  });

  router.post('/categories', (req, res) => {
    res.status(201).json(service.createCategory(req.body));
  });

  router.delete('/categories/:id', (req, res) => {
    res.json(service.deleteCategory(req.params.id));
  });

  // Locations / Warehouses
  router.get('/locations', (_req, res) => {
    res.json(service.listLocations());
  });

  router.get('/locations/matrix', (_req, res) => {
    res.json(service.getStockMatrix());
  });

  router.post('/locations', (req, res) => {
    res.status(201).json(service.createLocation(req.body));
  });

  router.put('/locations/:id', (req, res) => {
    res.json(service.updateLocation(req.params.id, req.body));
  });

  // Suppliers
  router.get('/suppliers', (req, res) => {
    res.json(service.listSuppliers({ search: req.query.search }));
  });

  router.post('/suppliers', (req, res) => {
    res.status(201).json(service.createSupplier(req.body));
  });

  router.put('/suppliers/:id', (req, res) => {
    res.json(service.updateSupplier(req.params.id, req.body));
  });

  router.delete('/suppliers/:id', (req, res) => {
    res.json(service.deleteSupplier(req.params.id));
  });

  // Purchase Orders
  router.get('/purchase-orders', (req, res) => {
    const { status, supplierId } = req.query;
    res.json(service.listPurchaseOrders({ status, supplierId }));
  });

  router.get('/purchase-orders/:id', (req, res) => {
    res.json(service.getPurchaseOrder(req.params.id));
  });

  router.post('/purchase-orders', (req, res) => {
    const po = service.createPurchaseOrder(req.body);
    res.status(201).json(po);
  });

  router.patch('/purchase-orders/:id/status', (req, res) => {
    const po = service.updatePurchaseOrderStatus(req.params.id, req.body);
    res.json(po);
  });

  router.post('/purchase-orders/:id/receive', (req, res) => {
    const po = service.receivePurchaseOrder(req.params.id, req.body || {});
    res.json(po);
  });

  // Audit Logs
  router.get('/audit-logs', (req, res) => {
    const { entityType, action, locationId, productId, search, limit, offset } = req.query;
    res.json(
      service.listAuditLogs({
        entityType,
        action,
        locationId,
        productId,
        search,
        limit,
        offset,
      })
    );
  });

  // CSV Import & Export
  router.get('/csv/products/export', (_req, res) => {
    const csv = service.exportProductsCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="inventory-products.csv"');
    res.send(csv);
  });

  router.get('/csv/audit-logs/export', (_req, res) => {
    const csv = service.exportAuditLogsCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="inventory-audit-logs.csv"');
    res.send(csv);
  });

  router.post('/csv/products/import', (req, res) => {
    const csvText =
      typeof req.body === 'string' ? req.body : req.body?.csv ?? '';
    const result = service.importProductsCsv(csvText, {
      actor: req.body?.actor || 'CSV Importer',
    });
    res.json(result);
  });

  return router;
}
