import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { createAuditLog } from '../services/audit.service.js';

const router = Router();

const supplierSchema = z.object({
  name: z.string().min(1),
  contactPerson: z.string().optional(),
  phoneNumber: z.string().optional(),
  email: z.string().email().optional().or(z.literal('')),
  address: z.string().optional(),
});

router.use(requireAuth);

router.get('/', async (_req, res, next) => {
  try {
    const suppliers = await prisma.supplier.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { purchaseOrders: true } } },
    });
    res.json({
      suppliers: suppliers.map((s) => ({
        ...s,
        purchaseOrderCount: s._count.purchaseOrders,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/history', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const orders = await prisma.purchaseOrder.findMany({
      where: { supplierId: id },
      orderBy: { createdAt: 'desc' },
      include: {
        store: { select: { id: true, name: true, code: true } },
        lines: { include: { variant: { include: { product: true } } } },
      },
    });
    res.json({ history: orders });
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('products.create'), async (req, res, next) => {
  try {
    const data = supplierSchema.parse(req.body);
    const supplier = await prisma.supplier.create({
      data: { ...data, email: data.email || null },
    });
    await createAuditLog({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'Supplier',
      entityId: supplier.id,
      newValue: { name: supplier.name },
      ipAddress: req.ip,
    });
    res.status(201).json({ supplier });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requirePermission('products.edit'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = supplierSchema.partial().parse(req.body);
    const existing = await prisma.supplier.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'Supplier not found');

    const supplier = await prisma.supplier.update({
      where: { id },
      data: { ...data, email: data.email === '' ? null : data.email },
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'Supplier',
      entityId: id,
      ipAddress: req.ip,
    });

    res.json({ supplier });
  } catch (err) {
    next(err);
  }
});

export default router;
