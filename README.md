# StockPulse — Inventory Management System

Full-stack Inventory Management System built with **React + Vite**, **Node.js + Express**, and **SQLite (`node:sqlite`)**.

## Features

- **Operations Dashboard**: Real-time inventory cost/retail valuation, units on hand, low-stock & out-of-stock alert queue, category & warehouse breakdowns, and recent activity feed.
- **Core Inventory & SKUs**: Full CRUD for products, reorder thresholds, multi-location stock chips, inline Stock In / Stock Out / Cycle Count adjustments, and negative-stock prevention.
- **Multi-Location & Warehouse Transfers**: Manage warehouses, retail stores, and staging bays; inspect the cross-location stock matrix; execute atomic warehouse-to-warehouse transfers with generated reference codes (`TRF-YYYY-NNNN`).
- **Suppliers & Purchase Orders**: Supplier directory with lead times, multi-line PO creation (including one-click PO creation from low-stock alerts), partial/full PO receiving directly into destination warehouse stock, and status tracking.
- **CSV Import & Export**: Bulk import/upsert SKUs and initial warehouse quantities via CSV, and export current product inventory or audit logs as CSV.
- **Immutable Audit History**: Filterable log of every stock adjustment, transfer, purchase order event, product change, and CSV import.

## Project Structure

```text
inventory-management/
├── client/          # React + Vite frontend
├── server/          # Express API + node:sqlite database & tests
├── scripts/dev.mjs  # Concurrent dev runner (server + client)
└── package.json
```

## Getting Started

1. Install dependencies (if not already installed):
   ```bash
   npm --prefix server install
   npm --prefix client install
   ```

2. Run in development mode (API on `http://localhost:3001`, UI on `http://localhost:5173`):
   ```bash
   npm run dev
   ```

3. Build for production & serve from Express:
   ```bash
   npm run build
   npm start
   ```

4. Run backend integration tests:
   ```bash
   npm test
   ```
