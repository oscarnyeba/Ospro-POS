import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { createAuditLog } from '../services/audit.service.js';
import { getStoreInventoryMetrics } from '../services/inventory.service.js';
import { getStoreSalesMetrics } from '../services/pos.service.js';

const router = Router();

const storeSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(2).max(20),
  address: z.string().optional(),
  contactNumber: z.string().optional(),
  email: z.string().email().optional().or(z.literal('')),
  managerId: z.string().cuid().optional().nullable(),
  status: z.enum(['ACTIVE', 'INACTIVE']).default('ACTIVE'),
});

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const canManage = req.user!.permissions.includes('stores.manage');
    const where =
      canManage || req.user!.roleName === 'System Administrator'
        ? {}
        : { id: { in: req.user!.storeIds } };

    const stores = await prisma.store.findMany({
      where,
      orderBy: { name: 'asc' },
      include: { manager: { select: { id: true, fullName: true } } },
    });

    res.json({
      stores: stores.map((s) => ({
        id: s.id,
        name: s.name,
        code: s.code,
        address: s.address,
        contactNumber: s.contactNumber,
        email: s.email,
        status: s.status,
        manager: s.manager,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/dashboard', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const store = await prisma.store.findUnique({ where: { id } });
    if (!store) throw new AppError(404, 'Store not found');

    const hasAccess =
      req.user!.permissions.includes('stores.manage') ||
      req.user!.roleName === 'System Administrator' ||
      req.user!.storeIds.includes(store.id);

    if (!hasAccess) throw new AppError(403, 'Access denied');

    const [inventory, sales] = await Promise.all([
      getStoreInventoryMetrics(store.id),
      getStoreSalesMetrics(store.id),
    ]);

    res.json({
      dashboard: {
        storeId: store.id,
        storeName: store.name,
        currentStockValue: inventory.currentStockValue,
        dailySales: sales.dailySales,
        monthlySales: sales.monthlySales,
        lowStockCount: inventory.lowStockCount,
        outOfStockCount: inventory.outOfStockCount,
        totalSkuCount: inventory.totalSkuCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('stores.manage'), async (req, res, next) => {
  try {
    const data = storeSchema.parse(req.body);

    const existing = await prisma.store.findUnique({ where: { code: data.code } });
    if (existing) throw new AppError(409, 'Store code already exists');

    const store = await prisma.store.create({
      data: {
        name: data.name,
        code: data.code.toUpperCase(),
        address: data.address,
        contactNumber: data.contactNumber,
        email: data.email || null,
        managerId: data.managerId,
        status: data.status,
      },
      include: { manager: { select: { id: true, fullName: true } } },
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'Store',
      entityId: store.id,
      storeId: store.id,
      newValue: { name: store.name, code: store.code },
      ipAddress: req.ip,
    });

    res.status(201).json({ store });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requirePermission('stores.manage'), async (req, res, next) => {
  try {
    const data = storeSchema.partial().parse(req.body);
    const id = String(req.params.id);
    const existing = await prisma.store.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'Store not found');

    if (data.code && data.code !== existing.code) {
      const codeTaken = await prisma.store.findUnique({ where: { code: data.code } });
      if (codeTaken) throw new AppError(409, 'Store code already exists');
    }

    const store = await prisma.store.update({
      where: { id: existing.id },
      data: {
        ...data,
        code: data.code?.toUpperCase(),
        email: data.email === '' ? null : data.email,
      },
      include: { manager: { select: { id: true, fullName: true } } },
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'Store',
      entityId: store.id,
      storeId: store.id,
      previousValue: { name: existing.name, status: existing.status },
      newValue: data,
      ipAddress: req.ip,
    });

    res.json({ store });
  } catch (err) {
    next(err);
  }
});

export default router;
