import { useEffect, useState } from 'react';
import { ArrowLeftRight, Plus, Warehouse } from 'lucide-react';
import { api } from '../api/client.js';
import { StatusBadge, formatCurrency, formatDateTime, formatNumber } from '../components/Badge.jsx';
import { Modal } from '../components/Modal.jsx';

export function WarehousesPage({ locations, onAdjustStock, onDataChanged, notify }) {
  const [matrix, setMatrix] = useState({ locations: [], products: [] });
  const [transfers, setTransfers] = useState([]);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('matrix');

  async function loadAll() {
    try {
      const [m, t] = await Promise.all([api.getStockMatrix(), api.listTransfers()]);
      setMatrix(m);
      setTransfers(t);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    loadAll();
  }, [locations]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Warehouses & Stock Transfers</h1>
          <p className="page-subtitle">
            Monitor stock across fulfillment hubs, retail stores, and staging bays, and move inventory atomically.
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setLocModalOpen(true)}
          >
            <Plus size={15} />
            Add Location
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setTransferModalOpen(true)}
          >
            <ArrowLeftRight size={15} />
            New Transfer
          </button>
        </div>
      </div>

      {/* Location Cards */}
      <div className="grid-3">
        {locations.map((loc) => (
          <div key={loc.id} className="kpi-card">
            <div className="kpi-top">
              <span className="mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                {loc.code}
              </span>
              <StatusBadge status={loc.type} />
            </div>
            <div style={{ fontWeight: 600, fontSize: 15 }}>{loc.name}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {loc.address || 'No address specified'}
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                paddingTop: 8,
                marginTop: 'auto',
                borderTop: '1px solid var(--border)',
                fontSize: 12.5,
              }}
            >
              <span>
                <strong className="mono">{formatNumber(loc.total_units)}</strong> units ({loc.sku_count} SKUs)
              </span>
              <span className="mono" style={{ fontWeight: 600 }}>
                {formatCurrency(loc.total_value)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs: Stock Matrix vs Transfer History */}
      <div className="card">
        <div className="tabs">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'matrix' ? 'active' : ''}`}
            onClick={() => setActiveTab('matrix')}
          >
            Multi-Location Stock Matrix
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'transfers' ? 'active' : ''}`}
            onClick={() => setActiveTab('transfers')}
          >
            Transfer History ({transfers.length})
          </button>
        </div>

        {activeTab === 'matrix' ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  {matrix.locations.map((l) => (
                    <th key={l.id} className="mono">
                      {l.code}
                    </th>
                  ))}
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {matrix.products.map((prod) => (
                  <tr key={prod.id}>
                    <td className="mono" style={{ fontWeight: 600, fontSize: 12.5 }}>
                      {prod.sku}
                    </td>
                    <td>{prod.name}</td>
                    {matrix.locations.map((loc) => {
                      const entry = prod.stock_by_location.find(
                        (s) => s.location_id === loc.id
                      );
                      const qty = entry ? entry.quantity : 0;
                      return (
                        <td key={loc.id}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm mono"
                            style={{
                              minWidth: 48,
                              color: qty === 0 ? 'var(--text-muted)' : 'var(--text-primary)',
                            }}
                            title={`Click to adjust ${prod.sku} at ${loc.code}`}
                            onClick={() => onAdjustStock(prod, loc.id)}
                          >
                            {qty}
                          </button>
                        </td>
                      );
                    })}
                    <td className="mono" style={{ fontWeight: 700 }}>
                      {prod.total_stock}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : transfers.length === 0 ? (
          <div className="empty-state">
            <Warehouse size={26} style={{ marginBottom: 8 }} />
            <div>No warehouse transfers recorded yet.</div>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ref Code</th>
                  <th>Date</th>
                  <th>SKU / Product</th>
                  <th>From</th>
                  <th>To</th>
                  <th>Quantity</th>
                  <th>Notes</th>
                  <th>By</th>
                </tr>
              </thead>
              <tbody>
                {transfers.map((trf) => (
                  <tr key={trf.id}>
                    <td className="mono" style={{ fontWeight: 600 }}>
                      {trf.reference_code}
                    </td>
                    <td className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {formatDateTime(trf.created_at)}
                    </td>
                    <td>
                      <span className="mono" style={{ fontWeight: 600 }}>
                        {trf.sku}
                      </span>{' '}
                      · {trf.product_name}
                    </td>
                    <td>
                      <span className="loc-chip">{trf.from_code}</span>
                    </td>
                    <td>
                      <span className="loc-chip">{trf.to_code}</span>
                    </td>
                    <td className="mono" style={{ fontWeight: 600 }}>
                      {trf.quantity} {trf.unit}
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>{trf.notes || '—'}</td>
                    <td>{trf.performed_by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <TransferModal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        products={matrix.products}
        locations={matrix.locations}
        notify={notify}
        onTransferred={() => {
          loadAll();
          onDataChanged?.();
        }}
      />

      <LocationFormModal
        open={locModalOpen}
        onClose={() => setLocModalOpen(false)}
        notify={notify}
        onSaved={() => {
          loadAll();
          onDataChanged?.();
        }}
      />
    </div>
  );
}

function TransferModal({ open, onClose, products, locations, notify, onTransferred }) {
  const [productId, setProductId] = useState('');
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setProductId(products[0]?.id ? String(products[0].id) : '');
    setFromId(locations[0]?.id ? String(locations[0].id) : '');
    setToId(locations[1]?.id ? String(locations[1].id) : '');
    setQuantity('1');
    setNotes('');
  }, [open, products, locations]);

  const selectedProduct = products.find((p) => String(p.id) === String(productId));
  const sourceAvailable =
    selectedProduct?.stock_by_location?.find((l) => String(l.location_id) === String(fromId))
      ?.quantity ?? 0;

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const trf = await api.createTransfer({
        product_id: Number(productId),
        from_location_id: Number(fromId),
        to_location_id: Number(toId),
        quantity: Number(quantity),
        notes,
      });
      notify(`Completed transfer ${trf.reference_code}`, 'success');
      onTransferred?.();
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
      title="Transfer Stock Between Warehouses"
      size="md"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="transfer-form"
            className="btn btn-primary"
            disabled={submitting}
          >
            {submitting ? 'Transferring...' : 'Execute Transfer'}
          </button>
        </>
      }
    >
      <form id="transfer-form" onSubmit={handleSubmit} className="form-grid">
        <div className="form-field full">
          <label className="form-label">Product / SKU</label>
          <select
            className="select"
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            required
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.name} (Total: {p.total_stock})
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label className="form-label">Source Location</label>
          <select
            className="select"
            value={fromId}
            onChange={(e) => setFromId(e.target.value)}
            required
          >
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.code} — {l.name}
              </option>
            ))}
          </select>
          <div className="form-help">
            Available at source: <strong className="mono">{sourceAvailable}</strong>
          </div>
        </div>

        <div className="form-field">
          <label className="form-label">Destination Location</label>
          <select
            className="select"
            value={toId}
            onChange={(e) => setToId(e.target.value)}
            required
          >
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.code} — {l.name}
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label className="form-label">Quantity</label>
          <input
            type="number"
            min="1"
            max={Math.max(1, sourceAvailable)}
            className="input mono"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
        </div>

        <div className="form-field">
          <label className="form-label">Notes</label>
          <input
            type="text"
            className="input"
            placeholder="Reason for stock rebalance"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}

function LocationFormModal({ open, onClose, notify, onSaved }) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState('warehouse');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCode('');
    setName('');
    setType('warehouse');
    setAddress('');
  }, [open]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.createLocation({ code, name, type, address });
      notify(`Added location ${code.toUpperCase()}`, 'success');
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
      title="Add Warehouse / Location"
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="location-form"
            className="btn btn-primary"
            disabled={submitting}
          >
            {submitting ? 'Creating...' : 'Create Location'}
          </button>
        </>
      }
    >
      <form id="location-form" onSubmit={handleSubmit} className="form-grid">
        <div className="form-field">
          <label className="form-label">Location Code *</label>
          <input
            type="text"
            className="input mono"
            placeholder="e.g. WH-SOUTH"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
        </div>
        <div className="form-field">
          <label className="form-label">Type</label>
          <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="warehouse">Warehouse</option>
            <option value="store">Retail Store</option>
            <option value="staging">Staging / QA</option>
          </select>
        </div>
        <div className="form-field full">
          <label className="form-label">Location Name *</label>
          <input
            type="text"
            className="input"
            placeholder="e.g. Dallas Regional Hub"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <div className="form-field full">
          <label className="form-label">Address</label>
          <input
            type="text"
            className="input"
            placeholder="Street, City, State"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
