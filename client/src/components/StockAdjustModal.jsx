import { useEffect, useState } from 'react';
import { Modal } from './Modal.jsx';
import { api } from '../api/client.js';

export function StockAdjustModal({
  open,
  onClose,
  product,
  locations,
  defaultLocationId = '',
  defaultMode = 'in',
  onSuccess,
  notify,
}) {
  const [locationId, setLocationId] = useState('');
  const [mode, setMode] = useState(defaultMode);
  const [quantity, setQuantity] = useState('1');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode(defaultMode);
    setQuantity(defaultMode === 'set' ? '0' : '10');
    setReference('');
    setReason('');
    const firstLoc = defaultLocationId || locations[0]?.id || '';
    setLocationId(String(firstLoc));
  }, [open, defaultLocationId, defaultMode, locations]);

  if (!product) return null;

  const currentLocStock =
    product.stock_by_location?.find((l) => String(l.location_id) === String(locationId))
      ?.quantity ?? 0;

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.adjustStock({
        product_id: product.id,
        location_id: Number(locationId),
        mode,
        quantity: Number(quantity),
        reference,
        reason,
      });
      notify(`Updated stock for ${product.sku}`, 'success');
      onSuccess?.();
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
      title={`Adjust Stock — ${product.sku}`}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="stock-adjust-form"
            className="btn btn-primary"
            disabled={submitting}
          >
            {submitting ? 'Saving...' : 'Apply Adjustment'}
          </button>
        </>
      }
    >
      <form id="stock-adjust-form" onSubmit={handleSubmit} className="form-grid">
        <div className="form-field full">
          <div style={{ fontWeight: 600 }}>{product.name}</div>
          <div className="form-help">
            Current total across all locations: <strong className="mono">{product.total_stock}</strong> {product.unit}
          </div>
        </div>

        <div className="form-field full">
          <label className="form-label">Warehouse / Location</label>
          <select
            className="select"
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
            required
          >
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.code} — {l.name}
              </option>
            ))}
          </select>
          <div className="form-help">
            Available at selected location: <strong className="mono">{currentLocStock}</strong> {product.unit}
          </div>
        </div>

        <div className="form-field">
          <label className="form-label">Operation</label>
          <select className="select" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="in">Stock In (+ Add)</option>
            <option value="out">Stock Out (- Remove)</option>
            <option value="set">Cycle Count (Set Exact)</option>
          </select>
        </div>

        <div className="form-field">
          <label className="form-label">Quantity ({product.unit})</label>
          <input
            type="number"
            min={mode === 'set' ? 0 : 1}
            className="input mono"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
        </div>

        <div className="form-field full">
          <label className="form-label">Reference Code (optional)</label>
          <input
            type="text"
            className="input"
            placeholder="e.g. SO-1042, RMA-99, CYCLE-DEC"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
        </div>

        <div className="form-field full">
          <label className="form-label">Reason / Notes</label>
          <input
            type="text"
            className="input"
            placeholder="e.g. Customer order fulfillment, damaged unit write-off"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
