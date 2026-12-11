import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { initDatabase } from './db/database.js';
import { createInventoryService } from './services/inventoryService.js';
import { createApiRouter } from './routes/api.js';
import { AppError } from './utils/errors.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp({
  dbPath = path.resolve(__dirname, '../../data/inventory.db'),
  seed = true,
} = {}) {
  const { db, runInTransaction } = initDatabase(dbPath, { seed });
  const service = createInventoryService({ db, runInTransaction });

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));
  app.use(express.text({ type: ['text/csv', 'text/plain'], limit: '5mb' }));

  app.use('/api', createApiRouter(service));

  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({
        error: err.message,
        ...(err.details ? { details: err.details } : {}),
      });
    }
    console.error('[Server Error]', err);
    return res.status(500).json({ error: 'Internal server error.' });
  });

  return { app, db, service };
}
