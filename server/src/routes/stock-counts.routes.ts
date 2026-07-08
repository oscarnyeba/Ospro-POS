import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { createAuditLog } from '../services/audit.service.js';
import { assertStoreAccess, resolveStoreId } from '../lib/storeAccess.js';
import { getStockQuantity, setStock } from '../services/stock.service.js';

const router = Router();

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const { storeId } = z.object({ storeId: z.string().cuid().optional() }).parse(req.query);
    const counts = await prisma.stockCount.findMany({
      where: storeId ? { storeId } : {},
      orderBy: { createdAt: 'desc' },
      include: {
        store: { select: { id: true, name: true, code: true } },
        countedBy: { select: { id: true, fullName: true } },
        _count: { select: { lines: true } },
      },
      take: 50,
    });
    res.json({ stockCounts: counts });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const count = await prisma.stockCount.findUnique({
      where: { id },
      include: {
        store: true,
        countedBy: { select: { id: true, fullName: true } },
        lines: { include: { variant: { include: { product: true } } } },
      },
    });
    if (!count) throw new AppError(404, 'Stock count not found');
    assertStoreAccess(req.user!, count.storeId);
    res.json({ stockCount: count });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { storeId, variantIds } = z
      .object({
        storeId: z.string().cuid(),
        variantIds: z.array(z.string().cuid()).optional(),
      })
      .parse(req.body);

    assertStoreAccess(req.user!, storeId);

    const variants =
      variantIds && variantIds.length > 0
        ? await prisma.productVariant.findMany({ where: { id: { in: variantIds } } })
        : await prisma.productVariant.findMany({
            where: { product: { isActive: true } },
          });

    const count = await prisma.$transaction(async (tx) => {
      const created = await tx.stockCount.create({
        data: {
          storeId,
          countedById: req.user!.id,
          status: 'IN_PROGRESS',
        },
      });

      for (const v of variants) {
        const expected = await getStockQuantity(storeId, v.id, tx);
        await tx.stockCountLine.create({
          data: {
            stockCountId: created.id,
            variantId: v.id,
            expectedQuantity: expected,
          },
        });
      }

      return tx.stockCount.findUniqueOrThrow({
        where: { id: created.id },
        include: { lines: { include: { variant: { include: { product: true } } } } },
      });
    });

    res.status(201).json({ stockCount: count });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/lines', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { lines } = z
      .object({
        lines: z.array(
          z.object({
            lineId: z.string().cuid(),
            countedQuantity: z.coerce.number().int().min(0),
          })
        ),
      })
      .parse(req.body);

    const count = await prisma.stockCount.findUnique({ where: { id } });
    if (!count) throw new AppError(404, 'Stock count not found');
    if (count.status !== 'IN_PROGRESS') throw new AppError(400, 'Count is already completed');
    assertStoreAccess(req.user!, count.storeId);

    for (const line of lines) {
      const existing = await prisma.stockCountLine.findUnique({ where: { id: line.lineId } });
      if (!existing || existing.stockCountId !== id) continue;
      const difference = line.countedQuantity - existing.expectedQuantity;
      await prisma.stockCountLine.update({
        where: { id: line.lineId },
        data: {
          countedQuantity: line.countedQuantity,
          difference,
        },
      });
    }

    const updated = await prisma.stockCount.findUnique({
      where: { id },
      include: { lines: { include: { variant: { include: { product: true } } } } },
    });

    res.json({ stockCount: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/complete', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { applyAdjustments } = z
      .object({ applyAdjustments: z.boolean().default(true) })
      .parse(req.body);

    const count = await prisma.stockCount.findUnique({
      where: { id },
      include: { lines: true },
    });
    if (!count) throw new AppError(404, 'Stock count not found');
    if (count.status !== 'IN_PROGRESS') throw new AppError(400, 'Count is already completed');
    assertStoreAccess(req.user!, count.storeId);

    await prisma.$transaction(async (tx) => {
      for (const line of count.lines) {
        if (line.countedQuantity == null) {
          throw new AppError(400, 'All lines must be counted before completing');
        }

        if (applyAdjustments && line.difference !== 0) {
          await setStock(count.storeId, line.variantId, line.countedQuantity, tx);
        }
      }

      await tx.stockCount.update({
        where: { id },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });
    });

    const varianceReport = await prisma.stockCount.findUnique({
      where: { id },
      include: {
        lines: {
          where: { difference: { not: 0 } },
          include: { variant: { include: { product: true } } },
        },
      },
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'COMPLETE',
      entityType: 'StockCount',
      entityId: id,
      storeId: count.storeId,
      ipAddress: req.ip,
    });

    res.json({ stockCount: varianceReport, message: 'Stock count completed' });
  } catch (err) {
    next(err);
  }
});

export default router;
