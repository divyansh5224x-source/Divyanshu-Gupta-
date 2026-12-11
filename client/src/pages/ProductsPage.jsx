import { useEffect, useState } from 'react';
import {
  ArrowUpDown,
  Download,
  Edit3,
  Eye,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api/client.js';
import {
  ActionBadge,
  StatusBadge,
  formatCurrency,
  formatDateTime,
} from '../components/Badge.jsx';
import { Modal } from '../components/Modal.jsx';

const SAMPLE_CSV = `sku,name,description,category,supplier,unit,unit_cost,unit_price,reorder_point,reorder_quantity,location_code,quantity
ELC-1099,USB-C GaN Charger 100W,Compact 4-port PD charger,Electronics,Apex Precision Hardware,pcs,32.00,69.00,15,30,WH-EAST,40
NET-2099,SFP+ 10G Transceiver,Single-mode fiber optic module,Networking,Meridian Network Systems,pcs,18.50,39.00,20,50,WH-WEST,25`;

export function ProductsPage({
  categories,
  suppliers,
  locations,
  onAdjustStock,
  onDataChanged,
  notify,
}) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [status, setStatus] = useState('');

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [detailProduct, setDetailProduct] = useState(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);

  async function loadProducts() {
    setLoading(true);
    try {
      const data = await api.listProducts({ search, categoryId, locationId, status });
      setProducts(data);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProducts();
  }, [search, categoryId, locationId, status]);

  async function openDetail(id) {
    try {
      const full = await api.getProduct(id);
      setDetailProduct(full);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDelete(product) {
    if (!window.confirm(`Delete ${product.sku} (${product.name})?`)) return;
    try {
      await api.deleteProduct(product.id);
      notify(`Deleted ${product.sku}`, 'success');
      loadProducts();
      onDataChanged?.();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Inventory & SKU Catalog</h1>
          <p className="page-subtitle">
            Manage products, reorder thresholds, multi-location stock levels, and CSV bulk import/export.
          </p>
        </div>
        <div className="header-actions">
          <a
            href={api.exportProductsCsvUrl}
            download="inventory-products.csv"
            className="btn btn-secondary"
            style={{ textDecoration: 'none' }}
          >
            <Download size={15} />
            Export CSV
          </a>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setCsvModalOpen(true)}
          >
            <Upload size={15} />
            Import CSV
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingProduct(null);
              setEditModalOpen(true);
            }}
          >
            <Plus size={15} />
            Add Product
          </button>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={15} />
            <input
              type="text"
              className="input"
              placeholder="Search by SKU, name, or description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="select"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
          >
            <option value="">All Locations</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.code} — {l.name}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="in_stock">In Stock</option>
            <option value="low_stock">Low Stock</option>
            <option value="out_of_stock">Out of Stock</option>
          </select>
        </div>

        {loading ? (
          <div className="empty-state">Loading products...</div>
        ) : products.length === 0 ? (
          <div className="empty-state">
            No products match your current filters.
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Category / Supplier</th>
                  <th>Cost / Price</th>
                  <th>Total Stock</th>
                  <th>Locations</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="mono" style={{ fontWeight: 600, fontSize: 12.5 }}>
                      {p.sku}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.name}</div>
                      {p.description && (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {p.description}
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ fontSize: 13 }}>{p.category_name || 'Uncategorized'}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {p.supplier_name || 'No supplier'}
                      </div>
                    </td>
                    <td className="mono" style={{ fontSize: 12.5 }}>
                      <div>{formatCurrency(p.unit_cost)} cost</div>
                      <div style={{ color: 'var(--text-muted)' }}>
                        {formatCurrency(p.unit_price)} sell
                      </div>
                    </td>
                    <td>
                      <div className="mono" style={{ fontWeight: 700, fontSize: 14 }}>
                        {p.total_stock}{' '}
                        <span style={{ fontWeight: 400, fontSize: 12, color: 'var(--text-muted)' }}>
                          {p.unit}
                        </span>
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        Reorder ≤ {p.reorder_point}
                      </div>
                    </td>
                    <td style={{ maxWidth: 230 }}>
                      {p.stock_by_location.filter((l) => l.quantity > 0).length === 0 ? (
                        <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>None</span>
                      ) : (
                        p.stock_by_location
                          .filter((l) => l.quantity > 0)
                          .map((l) => (
                            <span key={l.location_id} className="loc-chip">
                              {l.location_code}:{l.quantity}
                            </span>
                          ))
                      )}
                    </td>
                    <td>
                      <StatusBadge status={p.stock_status} />
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          title="Adjust stock"
                          onClick={() => onAdjustStock(p)}
                        >
                          <ArrowUpDown size={13} />
                          Stock
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          title="View SKU details"
                          onClick={() => openDetail(p.id)}
                        >
                          <Eye size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          title="Edit product"
                          onClick={() => {
                            setEditingProduct(p);
                            setEditModalOpen(true);
                          }}
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          title="Delete product"
                          onClick={() => handleDelete(p)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      <ProductFormModal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        product={editingProduct}
        categories={categories}
        suppliers={suppliers}
        locations={locations}
        notify={notify}
        onSaved={() => {
          loadProducts();
          onDataChanged?.();
        }}
      />

      {/* Product Detail Modal */}
      <Modal
        open={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        title={detailProduct ? `${detailProduct.sku} — ${detailProduct.name}` : ''}
        size="lg"
      >
        {detailProduct && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="grid-3" style={{ marginBottom: 0 }}>
              <div className="kpi-card">
                <div className="kpi-top">Total On Hand</div>
                <div className="kpi-value">
                  {detailProduct.total_stock} {detailProduct.unit}
                </div>
                <StatusBadge status={detailProduct.stock_status} />
              </div>
              <div className="kpi-card">
                <div className="kpi-top">Valuation (Cost)</div>
                <div className="kpi-value">
                  {formatCurrency(detailProduct.inventory_value)}
                </div>
                <div className="kpi-meta">
                  {formatCurrency(detailProduct.unit_cost)} / {detailProduct.unit}
                </div>
              </div>
              <div className="kpi-card">
                <div className="kpi-top">Reorder Policy</div>
                <div className="kpi-value">≤ {detailProduct.reorder_point}</div>
                <div className="kpi-meta">
                  Suggested order qty: {detailProduct.reorder_quantity}
                </div>
              </div>
            </div>

            <div>
              <h4 style={{ margin: '0 0 8px' }}>Stock by Warehouse / Location</h4>
              <div className="table-wrap card">
                <table>
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Location</th>
                      <th>Type</th>
                      <th>Quantity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailProduct.stock_by_location.map((loc) => (
                      <tr key={loc.location_id}>
                        <td className="mono" style={{ fontWeight: 600 }}>
                          {loc.location_code}
                        </td>
                        <td>{loc.location_name}</td>
                        <td>
                          <StatusBadge status={loc.location_type} />
                        </td>
                        <td className="mono" style={{ fontWeight: 600 }}>
                          {loc.quantity} {detailProduct.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h4 style={{ margin: '0 0 8px' }}>Recent SKU Audit Trail</h4>
              {detailProduct.recent_logs.length === 0 ? (
                <div className="kpi-meta">No logged activity for this SKU yet.</div>
              ) : (
                <div className="table-wrap card">
                  <table>
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Action</th>
                        <th>Delta</th>
                        <th>Summary</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailProduct.recent_logs.map((log) => (
                        <tr key={log.id}>
                          <td className="mono" style={{ fontSize: 12 }}>
                            {formatDateTime(log.created_at)}
                          </td>
                          <td>
                            <ActionBadge action={log.action} />
                          </td>
                          <td className="mono">
                            {log.quantity_delta > 0
                              ? `+${log.quantity_delta}`
                              : log.quantity_delta || '—'}
                          </td>
                          <td>{log.summary}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* CSV Import Modal */}
      <CsvImportModal
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        notify={notify}
        onImported={() => {
          loadProducts();
          onDataChanged?.();
        }}
      />
    </div>
  );
}

function ProductFormModal({
  open,
  onClose,
  product,
  categories,
  suppliers,
  locations,
  notify,
  onSaved,
}) {
  const isEdit = Boolean(product);
  const [form, setForm] = useState({
    sku: '',
    name: '',
    description: '',
    category_id: '',
    supplier_id: '',
    unit: 'pcs',
    unit_cost: '0',
    unit_price: '0',
    reorder_point: '10',
    reorder_quantity: '25',
    location_id: '',
    initial_quantity: '0',
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (product) {
      setForm({
        sku: product.sku,
        name: product.name,
        description: product.description || '',
        category_id: product.category_id ? String(product.category_id) : '',
        supplier_id: product.supplier_id ? String(product.supplier_id) : '',
        unit: product.unit || 'pcs',
        unit_cost: String(product.unit_cost ?? 0),
        unit_price: String(product.unit_price ?? 0),
        reorder_point: String(product.reorder_point ?? 10),
        reorder_quantity: String(product.reorder_quantity ?? 25),
        location_id: '',
        initial_quantity: '0',
      });
    } else {
      setForm({
        sku: '',
        name: '',
        description: '',
        category_id: categories[0]?.id ? String(categories[0].id) : '',
        supplier_id: suppliers[0]?.id ? String(suppliers[0].id) : '',
        unit: 'pcs',
        unit_cost: '0',
        unit_price: '0',
        reorder_point: '10',
        reorder_quantity: '25',
        location_id: locations[0]?.id ? String(locations[0].id) : '',
        initial_quantity: '0',
      });
    }
  }, [open, product, categories, suppliers, locations]);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        sku: form.sku,
        name: form.name,
        description: form.description,
        category_id: form.category_id ? Number(form.category_id) : null,
        supplier_id: form.supplier_id ? Number(form.supplier_id) : null,
        unit: form.unit,
        unit_cost: Number(form.unit_cost),
        unit_price: Number(form.unit_price),
        reorder_point: Number(form.reorder_point),
        reorder_quantity: Number(form.reorder_quantity),
      };

      if (!isEdit && Number(form.initial_quantity) > 0) {
        payload.location_id = Number(form.location_id);
        payload.initial_quantity = Number(form.initial_quantity);
      }

      if (isEdit) {
        await api.updateProduct(product.id, payload);
        notify(`Updated ${form.sku.toUpperCase()}`, 'success');
      } else {
        await api.createProduct(payload);
        notify(`Created ${form.sku.toUpperCase()}`, 'success');
      }
      onSaved?.();
      onClose();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit Product — ${product.sku}` : 'Add New Product / SKU'}
      size="md"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="product-form"
            className="btn btn-primary"
            disabled={submitting}
          >
            {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Product'}
          </button>
        </>
      }
    >
      <form id="product-form" onSubmit={handleSubmit} className="form-grid">
        <div className="form-field">
          <label className="form-label">SKU *</label>
          <input
            type="text"
            className="input mono"
            placeholder="e.g. ELC-1005"
            value={form.sku}
            onChange={(e) => updateField('sku', e.target.value)}
            required
          />
        </div>
        <div className="form-field">
          <label className="form-label">Unit of Measure</label>
          <input
            type="text"
            className="input"
            placeholder="pcs, box, roll, kg"
            value={form.unit}
            onChange={(e) => updateField('unit', e.target.value)}
            required
          />
        </div>

        <div className="form-field full">
          <label className="form-label">Product Name *</label>
          <input
            type="text"
            className="input"
            placeholder="Product display name"
            value={form.name}
            onChange={(e) => updateField('name', e.target.value)}
            required
          />
        </div>

        <div className="form-field full">
          <label className="form-label">Description</label>
          <input
            type="text"
            className="input"
            placeholder="Short specifications or notes"
            value={form.description}
            onChange={(e) => updateField('description', e.target.value)}
          />
        </div>

        <div className="form-field">
          <label className="form-label">Category</label>
          <select
            className="select"
            value={form.category_id}
            onChange={(e) => updateField('category_id', e.target.value)}
          >
            <option value="">Uncategorized</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label className="form-label">Primary Supplier</label>
          <select
            className="select"
            value={form.supplier_id}
            onChange={(e) => updateField('supplier_id', e.target.value)}
          >
            <option value="">None</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label className="form-label">Unit Cost ($)</label>
          <input
            type="number"
            step="0.01"
            min="0"
            className="input mono"
            value={form.unit_cost}
            onChange={(e) => updateField('unit_cost', e.target.value)}
          />
        </div>
        <div className="form-field">
          <label className="form-label">Selling Price ($)</label>
          <input
            type="number"
            step="0.01"
            min="0"
            className="input mono"
            value={form.unit_price}
            onChange={(e) => updateField('unit_price', e.target.value)}
          />
        </div>

        <div className="form-field">
          <label className="form-label">Low-Stock Reorder Point</label>
          <input
            type="number"
            min="0"
            className="input mono"
            value={form.reorder_point}
            onChange={(e) => updateField('reorder_point', e.target.value)}
          />
        </div>
        <div className="form-field">
          <label className="form-label">Default Reorder Qty</label>
          <input
            type="number"
            min="0"
            className="input mono"
            value={form.reorder_quantity}
            onChange={(e) => updateField('reorder_quantity', e.target.value)}
          />
        </div>

        {!isEdit && (
          <>
            <div className="form-field">
              <label className="form-label">Initial Stock Location</label>
              <select
                className="select"
                value={form.location_id}
                onChange={(e) => updateField('location_id', e.target.value)}
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.code} — {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label className="form-label">Initial Stock Quantity</label>
              <input
                type="number"
                min="0"
                className="input mono"
                value={form.initial_quantity}
                onChange={(e) => updateField('initial_quantity', e.target.value)}
              />
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}

function CsvImportModal({ open, onClose, notify, onImported }) {
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) setResult(null);
  }, [open]);

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ''));
    };
    reader.readAsText(file);
  }

  async function handleImport() {
    setSubmitting(true);
    try {
      const summary = await api.importProductsCsv(csvText);
      setResult(summary);
      notify(
        `CSV imported: ${summary.created} created, ${summary.updated} updated`,
        'success'
      );
      onImported?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bulk Import Products via CSV"
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleImport}
            disabled={submitting || !csvText.trim()}
          >
            {submitting ? 'Importing...' : 'Run CSV Import'}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="form-help">
          Required columns: <code className="mono">sku, name</code>. Optional columns:{' '}
          <code className="mono">
            description, category, supplier, unit, unit_cost, unit_price, reorder_point, reorder_quantity, location_code, quantity
          </code>
          . Existing SKUs are updated; missing categories or suppliers are created automatically.
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="file" accept=".csv,text/csv" onChange={handleFileChange} />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setCsvText(SAMPLE_CSV)}
          >
            Load Sample CSV
          </button>
        </div>

        <textarea
          rows={8}
          className="textarea mono"
          style={{ fontSize: 12 }}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
        />

        {result && (
          <div className="card" style={{ padding: 14, background: 'var(--bg-subtle)' }}>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>
              Import Complete ({result.total_rows} rows processed)
            </div>
            <div style={{ fontSize: 13 }}>
              Created: <strong>{result.created}</strong> · Updated:{' '}
              <strong>{result.updated}</strong> · Stock levels set:{' '}
              <strong>{result.stock_updated}</strong>
            </div>
            {result.errors?.length > 0 && (
              <ul style={{ margin: '8px 0 0', paddingLeft: 18, color: 'var(--rose)', fontSize: 12.5 }}>
                {result.errors.map((err, i) => (
                  <li key={i}>
                    Line {err.line}: {err.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
