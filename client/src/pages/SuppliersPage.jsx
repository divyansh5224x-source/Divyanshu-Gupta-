import { useEffect, useState } from 'react';
import { Edit3, Mail, Phone, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../api/client.js';
import { Modal } from '../components/Modal.jsx';

export function SuppliersPage({ onDataChanged, notify }) {
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  async function loadSuppliers() {
    try {
      const data = await api.listSuppliers({ search });
      setSuppliers(data);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    loadSuppliers();
  }, [search]);

  async function handleDelete(supplier) {
    if (!window.confirm(`Delete supplier "${supplier.name}"?`)) return;
    try {
      await api.deleteSupplier(supplier.id);
      notify(`Deleted supplier ${supplier.name}`, 'success');
      loadSuppliers();
      onDataChanged?.();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Supplier Directory</h1>
          <p className="page-subtitle">
            Manage vendor contacts, standard lead times, and active restock orders.
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            <Plus size={15} />
            Add Supplier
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
              placeholder="Search suppliers by name, contact, or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Supplier</th>
                <th>Contact</th>
                <th>Lead Time</th>
                <th>Linked SKUs</th>
                <th>Open POs</th>
                <th>Notes</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {suppliers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty-state">
                    No suppliers found.
                  </td>
                </tr>
              ) : (
                suppliers.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{s.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {s.address || 'No address'}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{s.contact_name || '—'}</div>
                      <div
                        style={{
                          display: 'flex',
                          gap: 10,
                          fontSize: 12,
                          color: 'var(--text-muted)',
                          marginTop: 2,
                        }}
                      >
                        {s.email && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Mail size={12} /> {s.email}
                          </span>
                        )}
                        {s.phone && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Phone size={12} /> {s.phone}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="mono">{s.lead_time_days} days</td>
                    <td className="mono">{s.product_count}</td>
                    <td>
                      <span className={`badge ${s.open_po_count > 0 ? 'badge-blue' : 'badge-slate'}`}>
                        {s.open_po_count} open
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', maxWidth: 240 }}>
                      {s.notes || '—'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn-icon"
                          title="Edit supplier"
                          onClick={() => {
                            setEditing(s);
                            setModalOpen(true);
                          }}
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          title="Delete supplier"
                          onClick={() => handleDelete(s)}
                        >
                          <Trash2 size={14} />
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

      <SupplierFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        supplier={editing}
        notify={notify}
        onSaved={() => {
          loadSuppliers();
          onDataChanged?.();
        }}
      />
    </div>
  );
}

function SupplierFormModal({ open, onClose, supplier, notify, onSaved }) {
  const isEdit = Boolean(supplier);
  const [form, setForm] = useState({
    name: '',
    contact_name: '',
    email: '',
    phone: '',
    address: '',
    lead_time_days: '7',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (supplier) {
      setForm({
        name: supplier.name || '',
        contact_name: supplier.contact_name || '',
        email: supplier.email || '',
        phone: supplier.phone || '',
        address: supplier.address || '',
        lead_time_days: String(supplier.lead_time_days ?? 7),
        notes: supplier.notes || '',
      });
    } else {
      setForm({
        name: '',
        contact_name: '',
        email: '',
        phone: '',
        address: '',
        lead_time_days: '7',
        notes: '',
      });
    }
  }, [open, supplier]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        lead_time_days: Number(form.lead_time_days),
      };
      if (isEdit) {
        await api.updateSupplier(supplier.id, payload);
        notify(`Updated ${form.name}`, 'success');
      } else {
        await api.createSupplier(payload);
        notify(`Added supplier ${form.name}`, 'success');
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
      title={isEdit ? `Edit Supplier — ${supplier.name}` : 'Add Supplier'}
      size="md"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            form="supplier-form"
            className="btn btn-primary"
            disabled={submitting}
          >
            {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Supplier'}
          </button>
        </>
      }
    >
      <form id="supplier-form" onSubmit={handleSubmit} className="form-grid">
        <div className="form-field full">
          <label className="form-label">Company Name *</label>
          <input
            type="text"
            className="input"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
        </div>
        <div className="form-field">
          <label className="form-label">Primary Contact</label>
          <input
            type="text"
            className="input"
            value={form.contact_name}
            onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
          />
        </div>
        <div className="form-field">
          <label className="form-label">Lead Time (Days)</label>
          <input
            type="number"
            min="0"
            className="input mono"
            value={form.lead_time_days}
            onChange={(e) => setForm({ ...form, lead_time_days: e.target.value })}
          />
        </div>
        <div className="form-field">
          <label className="form-label">Email</label>
          <input
            type="email"
            className="input"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </div>
        <div className="form-field">
          <label className="form-label">Phone</label>
          <input
            type="text"
            className="input"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </div>
        <div className="form-field full">
          <label className="form-label">Address</label>
          <input
            type="text"
            className="input"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
        </div>
        <div className="form-field full">
          <label className="form-label">Notes</label>
          <textarea
            rows={2}
            className="textarea"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>
      </form>
    </Modal>
  );
}
