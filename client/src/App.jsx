import { useCallback, useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { api } from './api/client.js';
import { Sidebar } from './components/Sidebar.jsx';
import { StockAdjustModal } from './components/StockAdjustModal.jsx';
import { ToastStack } from './components/Toast.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { ProductsPage } from './pages/ProductsPage.jsx';
import { WarehousesPage } from './pages/WarehousesPage.jsx';
import { SuppliersPage } from './pages/SuppliersPage.jsx';
import { PurchaseOrdersPage } from './pages/PurchaseOrdersPage.jsx';
import { AuditLogPage } from './pages/AuditLogPage.jsx';

export function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [dashboard, setDashboard] = useState(null);
  const [categories, setCategories] = useState([]);
  const [locations, setLocations] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [refreshTick, setRefreshTick] = useState(0);

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [prefillPoProduct, setPrefillPoProduct] = useState(null);
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const loadSharedData = useCallback(async () => {
    try {
      const [dash, cats, locs, sups] = await Promise.all([
        api.getDashboard(),
        api.listCategories(),
        api.listLocations(),
        api.listSuppliers(),
      ]);
      setDashboard(dash);
      setCategories(cats);
      setLocations(locs);
      setSuppliers(sups);
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [notify]);

  useEffect(() => {
    loadSharedData();
  }, [loadSharedData, refreshTick]);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const lowStockCount =
    (dashboard?.kpis?.low_stock_count || 0) +
    (dashboard?.kpis?.out_of_stock_count || 0);
  const openPoCount = dashboard?.kpis?.open_po_count || 0;

  return (
    <div className="app-shell">
      <Sidebar
        activeTab={activeTab}
        onNavigate={setActiveTab}
        lowStockAlertsCount={lowStockCount}
        openPoCount={openPoCount}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="main-area">
        <header className="mobile-header">
          <div style={{ fontWeight: 700, fontSize: 15 }}>StockPulse</div>
          <button
            type="button"
            className="btn-icon"
            style={{ background: 'transparent', color: '#fff', borderColor: '#334155' }}
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle navigation"
          >
            <Menu size={18} />
          </button>
        </header>

        <main className="main-content">
          {activeTab === 'dashboard' && (
            <DashboardPage
              dashboard={dashboard}
              onNavigate={setActiveTab}
              onQuickAdjust={(prod) =>
                setAdjustTarget({ product: prod, locationId: '', mode: 'in' })
              }
              onQuickCreatePo={(prod) => {
                setPrefillPoProduct(prod);
                setActiveTab('purchase-orders');
              }}
              onRefresh={triggerRefresh}
            />
          )}

          {activeTab === 'products' && (
            <ProductsPage
              key={refreshTick}
              categories={categories}
              suppliers={suppliers}
              locations={locations}
              onAdjustStock={(prod, locId = '') =>
                setAdjustTarget({ product: prod, locationId: locId, mode: 'in' })
              }
              onDataChanged={triggerRefresh}
              notify={notify}
            />
          )}

          {activeTab === 'warehouses' && (
            <WarehousesPage
              key={refreshTick}
              locations={locations}
              onAdjustStock={(prod, locId = '') =>
                setAdjustTarget({ product: prod, locationId: locId, mode: 'set' })
              }
              onDataChanged={triggerRefresh}
              notify={notify}
            />
          )}

          {activeTab === 'suppliers' && (
            <SuppliersPage onDataChanged={triggerRefresh} notify={notify} />
          )}

          {activeTab === 'purchase-orders' && (
            <PurchaseOrdersPage
              suppliers={suppliers}
              locations={locations}
              prefillProduct={prefillPoProduct}
              onClearPrefill={() => setPrefillPoProduct(null)}
              onDataChanged={triggerRefresh}
              notify={notify}
            />
          )}

          {activeTab === 'audit' && (
            <AuditLogPage key={refreshTick} locations={locations} notify={notify} />
          )}
        </main>
      </div>

      <StockAdjustModal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        product={adjustTarget?.product}
        locations={locations}
        defaultLocationId={adjustTarget?.locationId}
        defaultMode={adjustTarget?.mode || 'in'}
        onSuccess={triggerRefresh}
        notify={notify}
      />

      <ToastStack toasts={toasts} />
    </div>
  );
}
