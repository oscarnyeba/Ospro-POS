import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import authRoutes from './routes/auth.routes.js';
import usersRoutes from './routes/users.routes.js';
import rolesRoutes from './routes/roles.routes.js';
import storesRoutes from './routes/stores.routes.js';
import auditRoutes from './routes/audit.routes.js';
import departmentsRoutes from './routes/departments.routes.js';
import productsRoutes from './routes/products.routes.js';
import suppliersRoutes from './routes/suppliers.routes.js';
import purchaseOrdersRoutes from './routes/purchase-orders.routes.js';
import stockTransfersRoutes from './routes/stock-transfers.routes.js';
import stockCountsRoutes from './routes/stock-counts.routes.js';
import stockAdjustmentsRoutes from './routes/stock-adjustments.routes.js';
import inventoryRoutes from './routes/inventory.routes.js';
import posRoutes from './routes/pos.routes.js';
import reportsRoutes from './routes/reports.routes.js';
import systemRoutes from './routes/system.routes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { prisma } from './lib/prisma.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json());

  app.get('/api/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', service: 'retail-erp-api', version: '1.0.0', database: 'connected' });
    } catch {
      res.status(503).json({
        status: 'degraded',
        service: 'retail-erp-api',
        version: '1.0.0',
        database: 'disconnected',
        error: 'Database connection failed. Check DATABASE_URL and ensure PostgreSQL is running.',
      });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/roles', rolesRoutes);
  app.use('/api/stores', storesRoutes);
  app.use('/api/audit-logs', auditRoutes);
  app.use('/api/departments', departmentsRoutes);
  app.use('/api/products', productsRoutes);
  app.use('/api/suppliers', suppliersRoutes);
  app.use('/api/purchase-orders', purchaseOrdersRoutes);
  app.use('/api/stock-transfers', stockTransfersRoutes);
  app.use('/api/stock-counts', stockCountsRoutes);
  app.use('/api/stock-adjustments', stockAdjustmentsRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/pos', posRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/system', systemRoutes);

  if (process.env.SERVE_CLIENT === 'true') {
    const clientDist =
      process.env.CLIENT_DIST_PATH ??
      path.resolve(__dirname, '../../client/dist');

    app.use(express.static(clientDist));

    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);

  return app;
}
