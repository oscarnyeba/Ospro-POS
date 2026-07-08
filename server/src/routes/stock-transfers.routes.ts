import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { createAuditLog } from '../services/audit.service.js';
import { assertStoreAccess, getStoreFilter } from '../lib/storeAccess.js';
import { adjustStock, getStockQuantity } from '../services/stock.service.js';
import { generateDocumentNumber } from '../services/inventory.service.js';

const router = Router();

const lineSchema = z.object({
  variantId: z.string().cuid(),
  quantity: z.coerce.number().int().positive(),
});

const transferSchema = z.object({
  fromStoreId: z.string().cuid(),
  toStoreId: z.string().cuid(),
  notes: z.string().optional(),
  lines: z.array(lineSchema).min(1),
});

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const query = z
      .object({ status: z.string().optional() })
      .parse(req.query);

    const storeIds = req.user!.storeIds;
    const canAll =
      req.user!.roleName === 'System Administrator' ||
      req.user!.permissions.includes('stores.manage');

    const transfers = await prisma.stockTransfer.findMany({
      where: {
        ...(query.status ? { status: query.status as never } : {}),
        ...(canAll
          ? {}
          : {
              OR: [{ fromStoreId: { in: storeIds } }, { toStoreId: { in: storeIds } }],
            }),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        fromStore: { select: { id: true, name: true, code: true } },
        toStore: { select: { id: true, name: true, code: true } },
        requestedBy: { select: { id: true, fullName: true } },
        lines: { include: { variant: { include: { product: true } } } },
      },
    });

    res.json({ transfers });
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('stock.transfer'), async (req, res, next) => {
  try {
    const data = transferSchema.parse(req.body);
    if (data.fromStoreId === data.toStoreId) {
      throw new AppError(400, 'Source and destination stores must differ');
    }
    assertStoreAccess(req.user!, data.fromStoreId);

    for (const line of data.lines) {
      const available = await getStockQuantity(data.fromStoreId, line.variantId);
      if (available < line.quantity) {
        throw new AppError(400, `Insufficient stock for variant ${line.variantId}`);
      }
    }

    const transferNumber = await generateDocumentNumber('TRF');

    const transfer = await prisma.stockTransfer.create({
      data: {
        transferNumber,
        fromStoreId: data.fromStoreId,
        toStoreId: data.toStoreId,
        notes: data.notes,
        requestedById: req.user!.id,
        lines: { create: data.lines },
      },
      include: {
        fromStore: true,
        toStore: true,
        lines: { include: { variant: { include: { product: true } } } },
      },
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'StockTransfer',
      entityId: transfer.id,
      storeId: data.fromStoreId,
      newValue: { transferNumber },
      ipAddress: req.ip,
    });

    res.status(201).json({ transfer });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/approve', requirePermission('stock.transfer'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const transfer = await prisma.stockTransfer.findUnique({ where: { id } });
    if (!transfer) throw new AppError(404, 'Transfer not found');
    if (transfer.status !== 'PENDING') throw new AppError(400, 'Only pending transfers can be approved');
    assertStoreAccess(req.user!, transfer.fromStoreId);

    const updated = await prisma.stockTransfer.update({
      where: { id },
      data: {
        status: 'APPROVED',
        approvedById: req.user!.id,
        approvedAt: new Date(),
      },
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'APPROVE',
      entityType: 'StockTransfer',
      entityId: id,
      ipAddress: req.ip,
    });

    res.json({ transfer: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/dispatch', requirePermission('stock.transfer'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const transfer = await prisma.stockTransfer.findUnique({
      where: { id },
      include: { lines: true },
    });
    if (!transfer) throw new AppError(404, 'Transfer not found');
    if (transfer.status !== 'APPROVED') throw new AppError(400, 'Only approved transfers can be dispatched');
    assertStoreAccess(req.user!, transfer.fromStoreId);

    await prisma.$transaction(async (tx) => {
      for (const line of transfer.lines) {
        await adjustStock(transfer.fromStoreId, line.variantId, -line.quantity, tx);
      }
      await tx.stockTransfer.update({
        where: { id },
        data: { status: 'DISPATCHED', dispatchedAt: new Date() },
      });
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'DISPATCH',
      entityType: 'StockTransfer',
      entityId: id,
      storeId: transfer.fromStoreId,
      ipAddress: req.ip,
    });

    res.json({ message: 'Transfer dispatched' });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/receive', requirePermission('stock.transfer'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const body = z
      .object({
        lines: z
          .array(
            z.object({
              lineId: z.string().cuid(),
              receivedQuantity: z.coerce.number().int().min(0),
            })
          )
          .optional(),
      })
      .parse(req.body);

    const transfer = await prisma.stockTransfer.findUnique({
      where: { id },
      include: { lines: true },
    });
    if (!transfer) throw new AppError(404, 'Transfer not found');
    if (transfer.status !== 'DISPATCHED') {
      throw new AppError(400, 'Only dispatched transfers can be received');
    }
    assertStoreAccess(req.user!, transfer.toStoreId);

    const receiveMap = new Map(body.lines?.map((l) => [l.lineId, l.receivedQuantity]) ?? []);

    await prisma.$transaction(async (tx) => {
      for (const line of transfer.lines) {
        const qty = receiveMap.get(line.id) ?? line.quantity;
        const toReceive = Math.min(qty, line.quantity - line.receivedQuantity);
        if (toReceive <= 0) continue;

        await tx.stockTransferLine.update({
          where: { id: line.id },
          data: { receivedQuantity: line.receivedQuantity + toReceive },
        });

        await adjustStock(transfer.toStoreId, line.variantId, toReceive, tx);
      }

      await tx.stockTransfer.update({
        where: { id },
        data: { status: 'RECEIVED', receivedAt: new Date() },
      });
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'RECEIVE',
      entityType: 'StockTransfer',
      entityId: id,
      storeId: transfer.toStoreId,
      ipAddress: req.ip,
    });

    res.json({ message: 'Transfer received' });
  } catch (err) {
    next(err);
  }
});

export default router;
