async function request(path, options = {}) {
  const { headers, ...rest } = options;
  const res = await fetch(`/api${path}`, {
    headers: {
      ...(rest.body && typeof rest.body === 'string' && !headers?.['Content-Type']
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...headers,
    },
    ...rest,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(message);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json();
  }
  return res.text();
}

function toQuery(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      sp.set(key, String(val));
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  getDashboard: () => request('/dashboard'),

  // Products
  listProducts: (filters) => request(`/products${toQuery(filters)}`),
  getProduct: (id) => request(`/products/${id}`),
  createProduct: (data) =>
    request('/products', { method: 'POST', body: JSON.stringify(data) }),
  updateProduct: (id, data) =>
    request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteProduct: (id) => request(`/products/${id}`, { method: 'DELETE' }),

  // Categories
  listCategories: () => request('/categories'),
  createCategory: (data) =>
    request('/categories', { method: 'POST', body: JSON.stringify(data) }),

  // Stock & Transfers
  adjustStock: (data) =>
    request('/stock/adjust', { method: 'POST', body: JSON.stringify(data) }),
  listTransfers: (filters) => request(`/transfers${toQuery(filters)}`),
  createTransfer: (data) =>
    request('/transfers', { method: 'POST', body: JSON.stringify(data) }),

  // Locations
  listLocations: () => request('/locations'),
  getStockMatrix: () => request('/locations/matrix'),
  createLocation: (data) =>
    request('/locations', { method: 'POST', body: JSON.stringify(data) }),
  updateLocation: (id, data) =>
    request(`/locations/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  // Suppliers
  listSuppliers: (filters) => request(`/suppliers${toQuery(filters)}`),
  createSupplier: (data) =>
    request('/suppliers', { method: 'POST', body: JSON.stringify(data) }),
  updateSupplier: (id, data) =>
    request(`/suppliers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteSupplier: (id) => request(`/suppliers/${id}`, { method: 'DELETE' }),

  // Purchase Orders
  listPurchaseOrders: (filters) => request(`/purchase-orders${toQuery(filters)}`),
  getPurchaseOrder: (id) => request(`/purchase-orders/${id}`),
  createPurchaseOrder: (data) =>
    request('/purchase-orders', { method: 'POST', body: JSON.stringify(data) }),
  updatePurchaseOrderStatus: (id, status) =>
    request(`/purchase-orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  receivePurchaseOrder: (id, items) =>
    request(`/purchase-orders/${id}/receive`, {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),

  // Audit Logs
  listAuditLogs: (filters) => request(`/audit-logs${toQuery(filters)}`),

  // CSV
  importProductsCsv: (csvText) =>
    request('/csv/products/import', {
      method: 'POST',
      headers: { 'Content-Type': 'text/csv' },
      body: csvText,
    }),
  exportProductsCsvUrl: '/api/csv/products/export',
  exportAuditLogsCsvUrl: '/api/csv/audit-logs/export',
};
