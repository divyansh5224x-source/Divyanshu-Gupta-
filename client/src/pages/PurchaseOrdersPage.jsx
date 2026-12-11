import { useEffect, useState } from 'react';
import { Check, Eye, PackageCheck, Plus, Trash2, XCircle } from 'lucide-react';
import { api } from '../api/client.js';
import { StatusBadge, formatCurrency, formatDateTime } from '../components/Badge.jsx';
import { Modal } from '../components/Modal.jsx';

const STATUS_TABS = [
  { id: '', label: 'All Orders' },
  { id: 'draft', label: 'Draft' },
  { id: 'ordered', label: 'Ordered' },
  { id: 'partial', label: 'Partial' },
  { id: 'received', label: 'Received' },
  { id: 'cancelled', label: 'Cancelled' },
];

export function PurchaseOrdersPage({
  suppliers,
  locations,
  prefillProduct,
  onClearPrefill,
  onDataChanged,
  notify,
}) {
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [products, setProducts] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedPo, setSelectedPo] = useState(null);

  async function loadData() {
    try {
      const [poList, prodList] = await Promise.all([
        api.listPurchaseOrders({ status: statusFilter }),
        api.listProducts({}),
      ]);
      setOrders(poList);
      setProducts(prodList);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  useEffect(() => {
    if (prefillProduct) {
      setCreateOpen(true);
    }
  }, [prefillProduct]);

  async function openOrderDetail(poId) {
    try {
      const po = await api.getPurchaseOrder(poId);
      setSelectedPo(po);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleStatusChange(po, nextStatus) {
    try {
      const updated = await api.updatePurchaseOrderStatus(po.id, nextStatus);
      notify(`${po.po_number} marked as ${nextStatus}`, 'success');
      if (selectedPo?.id === po.id) setSelectedPo(updated);
      loadData();
      onDataChanged?.();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Purchase Orders & Restock</h1>
          <p className="page-subtitle">
            Create supplier purchase orders and receive partial or full shipments directly into warehouse stock.
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setCreateOpen(true)}
          >
            <Plus size={15} />
            Create Purchase Order
          </button>
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          {STATUS_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab-btn ${statusFilter === t.id ? 'active' : ''}`}
              onClick={() => setStatusFilter(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>PO Number</th>
                <th>Supplier</th>
                <th>Destination</th>
                <th>Progress</th>
                <th>Total Cost</th>
                <th>Expected</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="empty-state">
                    No purchase orders in this view.
                  </td>
                </tr>
              ) : (
                orders.map((po) => (
                  <tr key={po.id}>
                    <td>
                      <div className="mono" style={{ fontWeight: 700 }}>
                        {po.po_number}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {formatDateTime(po.created_at)}
                      </div>
                    </td>
                    <td style={{ fontWeight: 500 }}>{po.supplier_name}</td>
                    <td>
                      <span className="loc-chip">{po.destination_code}</span>
                    </td>
                    <td className="mono" style={{ fontSize: 12.5 }}>
                      {po.total_received} / {po.total_ordered} units ({po.item_count} lines)
                    </td>
                    <td className="mono" style={{ fontWeight: 600 }}>
                      {formatCurrency(po.total_cost)}
                    </td>
                    <td className="mono" style={{ fontSize: 12.5 }}>
                      {po.expected_date || '—'}
                    </td>
                    <td>
                      <StatusBadge status={po.status} />
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        {po.status === 'draft' && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleStatusChange(po, 'ordered')}
                          >
                            <Check size={13} />
                            Place Order
                          </button>
                        )}
                        {['ordered', 'partial'].includes(po.status) && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => openOrderDetail(po.id)}
                          >
                            <PackageCheck size={13} />
                            Receive
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-icon"
                          title="Inspect purchase order"
                          onClick={() => openOrderDetail(po.id)}
                        >
                          <Eye size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CreatePoModal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          onClearPrefill?.();
        }}
        suppliers={suppliers}
        locations={locations}
        products={products}
        prefillProduct={prefillProduct}
        notify={notify}
        onCreated={() => {
          loadData();
          onDataChanged?.();
        }}
      />

      <PoDetailModal
        po={selectedPo}
        onClose={() => setSelectedPo(null)}
        onStatusChange={handleStatusChange}
        onReceived={(updated) => {
          setSelectedPo(updated);
          loadData();
          onDataChanged?.();
        }}
        notify={notify}
      />
    </div>
  );
}

function CreatePoModal({
  open,
  onClose,
  suppliers,
  locations,
  products,
  prefillProduct,
  notify,
  onCreated,
}) {
  const [supplierId, setSupplierId] = useState('');
  const [destId, setDestId] = useState('');
  const [status, setStatus] = useState('ordered');
  const [expectedDate, setExpectedDate] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const defaultSup =
      prefillProduct?.supplier_id || suppliers[0]?.id || '';
    setSupplierId(String(defaultSup));
    setDestId(locations[0]?.id ? String(locations[0].id) : '');
    setStatus('ordered');
    const weekLater = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    setExpectedDate(weekLater);
    setNotes(
      prefillProduct
        ? `Auto-replenishment for low-stock SKU ${prefillProduct.sku}`
        : ''
    );

    if (prefillProduct) {
      setLines([
        {
          product_id: String(prefillProduct.id),
          quantity_ordered: String(prefillProduct.reorder_quantity || 20),
          unit_cost: String(prefillProduct.unit_cost || 0),
        },
      ]);
    } else if (products[0]) {
      setLines([
        {
          product_id: String(products[0].id),
          quantity_ordered: String(products[0].reorder_quantity || 20),
          unit_cost: String(products[0].unit_cost || 0),
        },
      ]);
    } else {
      setLines([]);
    }
  }, [open, prefillProduct, suppliers, locations, products]);

  function addLine() {
    if (!products[0]) return;
    setLines((prev) => [
      ...prev,
      {
        product_id: String(products[0].id),
        quantity_ordered: String(products[0].reorder_quantity || 10),
        unit_cost: String(products[0].unit_cost || 0),
      },
    ]);
  }

  function updateLine(idx, patch) {
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        const next = { ...line, ...patch };
        if (patch.product_id) {
          const prod = products.find((p) => String(p.id) === String(patch.product_id));
          if (prod) {
            next.unit_cost = String(prod.unit_cost);
            next.quantity_ordered = String(prod.reorder_quantity || 10);
          }
        }
        return next;
      })
    );
  }

  const totalOrderCost = lines.reduce(
    (sum, l) => sum + Number(l.quantity_ordered || 0) * Number(l.unit_cost || 0),
    0
  );

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const po = await api.createPurchaseOrder({
        supplier_id: Number(supplierId),
        destination_location_id: Number(destId),
        status,
        expected_date: expectedDate,
        notes,
        items: lines.map((l) => ({
          product_id: Number(l.product_id),
          quantity_ordered: Number(l.quantity_ordered),
          unit_cost: Number(l.unit_cost),
        })),
      });
      notify(`Created ${po.po_number}`, 'success');
      onCreated?.();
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
      title="Create Purchase Order"
      size="lg"
      footer={
        <>
          <div style={{ marginRight: 'auto', fontWeight: 600 }}>
            Order Total: <span className="mono">{formatCurrency(totalOrderCost)}</span>
          </div>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="create-po-form"
            className="btn btn-primary"
            disabled={submitting || lines.length === 0}
          >
            {submitting ? 'Creating...' : 'Create PO'}
          </button>
        </>
      }
    >
      <form id="create-po-form" onSubmit={handleSubmit} className="form-grid">
        <div className="form-field">
          <label className="form-label">Supplier *</label>
          <select
            className="select"
            value={supplierId}
            onChange={(e) => setSupplierId(e.target.value)}
            required
          >
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.lead_time_days}d lead)
              </option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label className="form-label">Destination Warehouse *</label>
          <select
            className="select"
            value={destId}
            onChange={(e) => setDestId(e.target.value)}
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
          <label className="form-label">Initial Status</label>
          <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="ordered">Ordered (Sent to Supplier)</option>
            <option value="draft">Draft (Internal Review)</option>
          </select>
        </div>

        <div className="form-field">
          <label className="form-label">Expected Delivery Date</label>
          <input
            type="date"
            className="input mono"
            value={expectedDate}
            onChange={(e) => setExpectedDate(e.target.value)}
          />
        </div>

        <div className="form-field full">
          <label className="form-label">Notes</label>
          <input
            type="text"
            className="input"
            placeholder="Shipping instructions or PO remarks"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="form-field full">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 6,
            }}
          >
            <label className="form-label">Line Items</label>
            <button type="button" className="btn btn-secondary btn-sm" onClick={addLine}>
              <Plus size={13} /> Add Line
            </button>
          </div>

          <div className="table-wrap card">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th style={{ width: 110 }}>Qty</th>
                  <th style={{ width: 120 }}>Unit Cost ($)</th>
                  <th style={{ width: 110 }}>Subtotal</th>
                  <th style={{ width: 44 }} />
                </tr>
              </thead>
              <tbody>
                {lines.map((line, idx) => (
                  <tr key={idx}>
                    <td>
                      <select
                        className="select"
                        value={line.product_id}
                        onChange={(e) =>
                          updateLine(idx, { product_id: e.target.value })
                        }
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.sku} — {p.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="number"
                        min="1"
                        className="input mono"
                        value={line.quantity_ordered}
                        onChange={(e) =>
                          updateLine(idx, { quantity_ordered: e.target.value })
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="input mono"
                        value={line.unit_cost}
                        onChange={(e) =>
                          updateLine(idx, { unit_cost: e.target.value })
                        }
                      />
                    </td>
                    <td className="mono" style={{ fontWeight: 600 }}>
                      {formatCurrency(
                        Number(line.quantity_ordered || 0) * Number(line.unit_cost || 0)
                      )}
                    </td>
                    <td>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() =>
                            setLines((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function PoDetailModal({ po, onClose, onStatusChange, onReceived, notify }) {
  const [receiveQty, setReceiveQty] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!po) return;
    const init = {};
    for (const item of po.items || []) {
      const remaining = Math.max(0, item.quantity_ordered - item.quantity_received);
      init[item.id] = String(remaining);
    }
    setReceiveQty(init);
  }, [po]);

  if (!po) return null;
  const canReceive = ['ordered', 'partial'].includes(po.status);

  async function handleReceive() {
    setSubmitting(true);
    try {
      const payloadItems = po.items
        .map((item) => ({
          purchase_order_item_id: item.id,
          quantity_received: Number(receiveQty[item.id] || 0),
        }))
        .filter((i) => i.quantity_received > 0);

      const updated = await api.receivePurchaseOrder(po.id, payloadItems);
      notify(`Received shipment for ${po.po_number} into ${po.destination_code}`, 'success');
      onReceived?.(updated);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={Boolean(po)}
      onClose={onClose}
      title={`${po.po_number} — ${po.supplier_name}`}
      size="lg"
      footer={
        <>
          {['draft', 'ordered'].includes(po.status) && (
            <button
              type="button"
              className="btn btn-danger"
              style={{ marginRight: 'auto' }}
              onClick={() => onStatusChange(po, 'cancelled')}
            >
              <XCircle size={14} />
              Cancel PO
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          {po.status === 'draft' && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onStatusChange(po, 'ordered')}
            >
              Mark as Ordered
            </button>
          )}
          {canReceive && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleReceive}
              disabled={submitting}
            >
              <PackageCheck size={15} />
              {submitting ? 'Receiving...' : `Receive into ${po.destination_code}`}
            </button>
          )}
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            padding: 14,
            borderRadius: 8,
            background: 'var(--bg-subtle)',
            border: '1px solid var(--border)',
          }}
        >
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Destination Warehouse</div>
            <div style={{ fontWeight: 600 }}>
              <span className="mono">{po.destination_code}</span> · {po.destination_name}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Expected Date</div>
            <div className="mono" style={{ fontWeight: 600 }}>
              {po.expected_date || '—'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Order Total</div>
            <div className="mono" style={{ fontWeight: 700 }}>
              {formatCurrency(po.total_cost)}
            </div>
          </div>
          <div>
            <StatusBadge status={po.status} />
          </div>
        </div>

        {po.notes && (
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            <strong>Notes:</strong> {po.notes}
          </div>
        )}

        <div className="table-wrap card">
          <table>
            <thead>
              <tr>
                <th>SKU / Product</th>
                <th>Ordered</th>
                <th>Received</th>
                <th>Remaining</th>
                <th>Unit Cost</th>
                {canReceive && <th style={{ width: 130 }}>Receive Now</th>}
              </tr>
            </thead>
            <tbody>
              {po.items.map((item) => {
                const remaining = Math.max(0, item.quantity_ordered - item.quantity_received);
                return (
                  <tr key={item.id}>
                    <td>
                      <div className="mono" style={{ fontWeight: 600 }}>
                        {item.sku}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        {item.product_name}
                      </div>
                    </td>
                    <td className="mono">
                      {item.quantity_ordered} {item.unit}
                    </td>
                    <td className="mono">{item.quantity_received}</td>
                    <td className="mono" style={{ fontWeight: 600 }}>
                      {remaining}
                    </td>
                    <td className="mono">{formatCurrency(item.unit_cost)}</td>
                    {canReceive && (
                      <td>
                        <input
                          type="number"
                          min="0"
                          max={remaining}
                          disabled={remaining === 0}
                          className="input mono"
                          value={receiveQty[item.id] ?? '0'}
                          onChange={(e) =>
                            setReceiveQty((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                        />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
