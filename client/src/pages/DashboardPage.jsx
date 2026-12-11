import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  ClipboardList,
  DollarSign,
  PackageCheck,
  RefreshCw,
} from 'lucide-react';
import {
  ActionBadge,
  StatusBadge,
  formatCurrency,
  formatDateTime,
  formatNumber,
} from '../components/Badge.jsx';

export function DashboardPage({
  dashboard,
  onNavigate,
  onQuickAdjust,
  onQuickCreatePo,
  onRefresh,
}) {
  if (!dashboard) {
    return <div className="empty-state">Loading dashboard metrics...</div>;
  }

  const { kpis, low_stock_alerts, category_breakdown, location_breakdown, recent_activity } =
    dashboard;

  const maxCatValue = Math.max(
    1,
    ...category_breakdown.map((c) => Number(c.total_value || 0))
  );
  const maxLocUnits = Math.max(
    1,
    ...location_breakdown.map((l) => Number(l.total_units || 0))
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Operations Dashboard</h1>
          <p className="page-subtitle">
            Real-time stock valuation, low-stock alerts, warehouse capacity, and recent movements.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={onRefresh}>
            <RefreshCw size={15} />
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate('products')}
          >
            Manage SKUs
            <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top">
            <span>Inventory Cost Value</span>
            <DollarSign size={16} color="#2563eb" />
          </div>
          <div className="kpi-value">{formatCurrency(kpis.total_cost_value)}</div>
          <div className="kpi-meta">
            Retail value: {formatCurrency(kpis.total_retail_value)}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Total Units On Hand</span>
            <Boxes size={16} color="#059669" />
          </div>
          <div className="kpi-value">{formatNumber(kpis.total_units)}</div>
          <div className="kpi-meta">
            Across {kpis.total_skus} SKUs in {kpis.warehouse_count} locations
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Low / Out-of-Stock Alerts</span>
            <AlertTriangle size={16} color="#d97706" />
          </div>
          <div
            className="kpi-value"
            style={{
              color:
                kpis.out_of_stock_count > 0
                  ? 'var(--rose)'
                  : kpis.low_stock_count > 0
                    ? 'var(--amber)'
                    : 'var(--emerald)',
            }}
          >
            {kpis.low_stock_count + kpis.out_of_stock_count}
          </div>
          <div className="kpi-meta">
            {kpis.out_of_stock_count} out of stock · {kpis.low_stock_count} below reorder point
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Open Purchase Orders</span>
            <ClipboardList size={16} color="#7c3aed" />
          </div>
          <div className="kpi-value">{kpis.open_po_count}</div>
          <div className="kpi-meta">{kpis.supplier_count} active suppliers</div>
        </div>
      </div>

      <div className="grid-2">
        {/* Low-Stock Alert Queue */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Low-Stock & Reorder Queue</h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onNavigate('purchase-orders')}
            >
              View POs
            </button>
          </div>
          {low_stock_alerts.length === 0 ? (
            <div className="empty-state">
              <PackageCheck size={28} color="#059669" style={{ marginBottom: 8 }} />
              <div>All active SKUs are above their reorder points.</div>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>SKU / Product</th>
                    <th>On Hand</th>
                    <th>Reorder At</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {low_stock_alerts.slice(0, 7).map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="mono" style={{ fontWeight: 600, fontSize: 12.5 }}>
                          {item.sku}
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                          {item.name}
                        </div>
                      </td>
                      <td className="mono" style={{ fontWeight: 600 }}>
                        {item.total_stock} {item.unit}
                      </td>
                      <td className="mono">{item.reorder_point}</td>
                      <td>
                        <StatusBadge status={item.stock_status} />
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onQuickAdjust(item)}
                          >
                            Restock
                          </button>
                          {item.supplier_id && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => onQuickCreatePo(item)}
                            >
                              Create PO
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Category & Warehouse Breakdown */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Inventory Value by Category</h2>
            </div>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {category_breakdown.map((cat) => {
                const pct = Math.round((Number(cat.total_value || 0) / maxCatValue) * 100);
                return (
                  <div key={cat.id}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 13,
                        marginBottom: 4,
                      }}
                    >
                      <span style={{ fontWeight: 500 }}>
                        {cat.name}{' '}
                        <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                          ({cat.sku_count} SKUs)
                        </span>
                      </span>
                      <span className="mono" style={{ fontWeight: 600 }}>
                        {formatCurrency(cat.total_value)}
                      </span>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{ width: `${pct}%`, background: cat.color || '#2563eb' }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Warehouse & Location Distribution</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate('warehouses')}
              >
                Transfer Stock
              </button>
            </div>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {location_breakdown.map((loc) => {
                const pct = Math.round((Number(loc.total_units || 0) / maxLocUnits) * 100);
                return (
                  <div key={loc.id}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 13,
                        marginBottom: 4,
                      }}
                    >
                      <span>
                        <strong className="mono">{loc.code}</strong> · {loc.name}
                      </span>
                      <span className="mono" style={{ fontWeight: 600 }}>
                        {formatNumber(loc.total_units)} units ({formatCurrency(loc.total_value)})
                      </span>
                    </div>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{ width: `${pct}%`, background: '#0d9488' }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Audit Activity */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Recent Inventory Movements & Activity</h2>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('audit')}
          >
            Full Audit Log
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Action</th>
                <th>Summary</th>
                <th>Delta</th>
                <th>Reference</th>
                <th>Actor</th>
              </tr>
            </thead>
            <tbody>
              {recent_activity.map((log) => (
                <tr key={log.id}>
                  <td className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {formatDateTime(log.created_at)}
                  </td>
                  <td>
                    <ActionBadge action={log.action} />
                  </td>
                  <td>{log.summary}</td>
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
                  <td className="mono" style={{ fontSize: 12 }}>
                    {log.reference || '—'}
                  </td>
                  <td style={{ color: 'var(--text-secondary)' }}>{log.actor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
