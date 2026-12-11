import { useEffect, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { api } from '../api/client.js';
import { ActionBadge, formatDateTime } from '../components/Badge.jsx';

export function AuditLogPage({ locations, notify }) {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');
  const [locationId, setLocationId] = useState('');

  async function loadLogs() {
    try {
      const data = await api.listAuditLogs({
        search,
        entityType,
        action,
        locationId,
        limit: 200,
      });
      setLogs(data.items);
      setTotal(data.total);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    loadLogs();
  }, [search, entityType, action, locationId]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Audit History Log</h1>
          <p className="page-subtitle">
            Immutable operational ledger of every stock movement, transfer, purchase order, and CSV import ({total} events).
          </p>
        </div>
        <div className="header-actions">
          <a
            href={api.exportAuditLogsCsvUrl}
            download="inventory-audit-logs.csv"
            className="btn btn-secondary"
            style={{ textDecoration: 'none' }}
          >
            <Download size={15} />
            Export Audit CSV
          </a>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={15} />
            <input
              type="text"
              className="input"
              placeholder="Search summary, SKU, reference, or actor..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="select"
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
          >
            <option value="">All Entities</option>
            <option value="stock">Stock Levels</option>
            <option value="transfer">Transfers</option>
            <option value="purchase_order">Purchase Orders</option>
            <option value="product">Products</option>
            <option value="supplier">Suppliers</option>
            <option value="location">Locations</option>
            <option value="csv_import">CSV Imports</option>
          </select>
          <select
            className="select"
            value={action}
            onChange={(e) => setAction(e.target.value)}
          >
            <option value="">All Actions</option>
            <option value="stock_in">Stock In</option>
            <option value="stock_out">Stock Out</option>
            <option value="stock_adjust">Cycle Count</option>
            <option value="transfer">Transfer</option>
            <option value="po_ordered">PO Ordered</option>
            <option value="po_received">PO Received</option>
            <option value="import">CSV Import</option>
          </select>
          <select
            className="select"
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
          >
            <option value="">All Locations</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.code}
              </option>
            ))}
          </select>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Action</th>
                <th>SKU</th>
                <th>Location</th>
                <th>Delta</th>
                <th>Balance</th>
                <th>Reference</th>
                <th>Summary</th>
                <th>Actor</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="empty-state">
                    No matching audit events found.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id}>
                    <td className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {formatDateTime(log.created_at)}
                    </td>
                    <td>
                      <ActionBadge action={log.action} />
                    </td>
                    <td className="mono" style={{ fontWeight: 600 }}>
                      {log.product_sku || '—'}
                    </td>
                    <td>
                      {log.location_code ? (
                        <span className="loc-chip">{log.location_code}</span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td
                      className="mono"
                      style={{
                        fontWeight: 600,
                        color:
                          log.quantity_delta > 0
                            ? 'var(--emerald)'
                            : log.quantity_delta < 0
                              ? 'var(--rose)'
                              : 'var(--text-muted)',
                      }}
                    >
                      {log.quantity_delta > 0
                        ? `+${log.quantity_delta}`
                        : log.quantity_delta < 0
                          ? log.quantity_delta
                          : '—'}
                    </td>
                    <td className="mono">
                      {log.balance_after !== null && log.balance_after !== undefined
                        ? log.balance_after
                        : '—'}
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {log.reference || '—'}
                    </td>
                    <td>{log.summary}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{log.actor}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
