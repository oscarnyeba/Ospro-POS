import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { assertStoreAccess } from '../lib/storeAccess.js';
import { getLowStockAlerts, getStoreInventoryMetrics } from '../services/inventory.service.js';

const router = Router();

router.use(requireAuth);

router.get('/alerts', async (req, res, next) => {
  try {
    const { storeId } = z.object({ storeId: z.string().cuid().optional() }).parse(req.query);
    if (storeId) assertStoreAccess(req.user!, storeId);
    const alerts = await getLowStockAlerts(storeId);
    res.json({ alerts });
  } catch (err) {
    next(err);
  }
});

router.get('/metrics', async (req, res, next) => {
  try {
    const { storeId } = z.object({ storeId: z.string().cuid() }).parse(req.query);
    assertStoreAccess(req.user!, storeId);
    const metrics = await getStoreInventoryMetrics(storeId);
    res.json({ metrics });
  } catch (err) {
    next(err);
  }
});

export default router;
