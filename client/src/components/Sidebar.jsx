import {
  LayoutDashboard,
  Package,
  Warehouse,
  Truck,
  ClipboardList,
  History,
  Boxes,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'products', label: 'Inventory & SKUs', icon: Package },
  { id: 'warehouses', label: 'Warehouses & Transfers', icon: Warehouse },
  { id: 'suppliers', label: 'Suppliers', icon: Truck },
  { id: 'purchase-orders', label: 'Purchase Orders', icon: ClipboardList },
  { id: 'audit', label: 'Audit History', icon: History },
];

export function Sidebar({
  activeTab,
  onNavigate,
  lowStockAlertsCount = 0,
  openPoCount = 0,
  mobileOpen = false,
  onCloseMobile,
}) {
  return (
    <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
      <div className="sidebar-brand">
        <div className="brand-icon">
          <Boxes size={20} />
        </div>
        <div>
          <div className="brand-title">StockPulse</div>
          <div className="brand-sub">Inventory Operations</div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          let badge = null;
          let badgeWarn = false;
          if (item.id === 'products' && lowStockAlertsCount > 0) {
            badge = lowStockAlertsCount;
            badgeWarn = true;
          } else if (item.id === 'purchase-orders' && openPoCount > 0) {
            badge = openPoCount;
          }

          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile?.();
              }}
            >
              <Icon size={17} />
              <span>{item.label}</span>
              {badge !== null && (
                <span className={`nav-badge ${badgeWarn ? 'warn' : ''}`}>{badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div>SQLite Local Store</div>
        <div style={{ marginTop: 2, color: '#64748b' }}>Open Internal Workspace</div>
      </div>
    </aside>
  );
}
