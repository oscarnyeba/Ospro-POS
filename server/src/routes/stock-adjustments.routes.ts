import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { createAuditLog } from '../services/audit.service.js';
import { assertStoreAccess } from '../lib/storeAccess.js';
import { adjustStock } from '../services/stock.service.js';

const router = Router();

const adjustmentSchema = z.object({
  storeId: z.string().cuid(),
  variantId: z.string().cuid(),
  quantityChange: z.coerce.number().int().refine((n) => n !== 0, 'Quantity change cannot be zero'),
  reason: z.enum(['DAMAGED', 'EXPIRED', 'LOST', 'THEFT', 'OTHER']),
  notes: z.string().optional(),
});

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const { storeId } = z.object({ storeId: z.string().cuid().optional() }).parse(req.query);

    const adjustments = await prisma.stockAdjustment.findMany({
      where: storeId ? { storeId } : {},
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        store: { select: { id: true, name: true, code: true } },
        variant: { include: { product: true } },
        createdBy: { select: { id: true, fullName: true } },
      },
    });

    res.json({ adjustments });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const data = adjustmentSchema.parse(req.body);
    assertStoreAccess(req.user!, data.storeId);

    const adjustment = await prisma.$transaction(async (tx) => {
      await adjustStock(data.storeId, data.variantId, data.quantityChange, tx);

      return tx.stockAdjustment.create({
        data: {
          storeId: data.storeId,
          variantId: data.variantId,
          quantityChange: data.quantityChange,
          reason: data.reason,
          notes: data.notes,
          createdById: req.user!.id,
        },
        include: {
          variant: { include: { product: true } },
          store: true,
          createdBy: { select: { id: true, fullName: true } },
        },
      });
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'ADJUST',
      entityType: 'StockAdjustment',
      entityId: adjustment.id,
      storeId: data.storeId,
      newValue: {
        variantId: data.variantId,
        quantityChange: data.quantityChange,
        reason: data.reason,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({ adjustment });
  } catch (err) {
    next(err);
  }
});

export default router;
