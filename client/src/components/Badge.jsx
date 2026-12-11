export function formatCurrency(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

export function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(Number(value || 0));
}

export function formatDateTime(str) {
  if (!str) return '—';
  const normalized = str.includes('T') ? str : str.replace(' ', 'T') + 'Z';
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return str;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const STATUS_MAP = {
  in_stock: { label: 'In Stock', tone: 'emerald' },
  low_stock: { label: 'Low Stock', tone: 'amber' },
  out_of_stock: { label: 'Out of Stock', tone: 'rose' },
  draft: { label: 'Draft', tone: 'slate' },
  ordered: { label: 'Ordered', tone: 'blue' },
  partial: { label: 'Partial', tone: 'amber' },
  received: { label: 'Received', tone: 'emerald' },
  cancelled: { label: 'Cancelled', tone: 'rose' },
  completed: { label: 'Completed', tone: 'emerald' },
  warehouse: { label: 'Warehouse', tone: 'blue' },
  store: { label: 'Store', tone: 'emerald' },
  staging: { label: 'Staging', tone: 'amber' },
};

export function StatusBadge({ status }) {
  const entry = STATUS_MAP[status] || { label: status, tone: 'slate' };
  return <span className={`badge badge-${entry.tone}`}>{entry.label}</span>;
}

const ACTION_MAP = {
  stock_in: { label: 'Stock In', tone: 'emerald' },
  stock_out: { label: 'Stock Out', tone: 'rose' },
  stock_adjust: { label: 'Adjusted', tone: 'amber' },
  transfer: { label: 'Transfer', tone: 'blue' },
  po_ordered: { label: 'PO Ordered', tone: 'blue' },
  po_received: { label: 'PO Received', tone: 'emerald' },
  po_cancelled: { label: 'PO Cancelled', tone: 'rose' },
  import: { label: 'CSV Import', tone: 'blue' },
  create: { label: 'Created', tone: 'slate' },
  update: { label: 'Updated', tone: 'slate' },
  delete: { label: 'Deleted', tone: 'rose' },
};

export function ActionBadge({ action }) {
  const entry = ACTION_MAP[action] || { label: action, tone: 'slate' };
  return <span className={`badge badge-${entry.tone}`}>{entry.label}</span>;
}
