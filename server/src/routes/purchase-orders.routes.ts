import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { createAuditLog } from '../services/audit.service.js';
import { assertStoreAccess, canAccessAllStores } from '../lib/storeAccess.js';
import { adjustStock } from '../services/stock.service.js';
import { generateDocumentNumber } from '../services/inventory.service.js';

const router = Router();

const lineSchema = z.object({
  variantId: z.string().cuid(),
  quantity: z.coerce.number().int().positive(),
  costPrice: z.coerce.number().min(0),
});

const poSchema = z.object({
  supplierId: z.string().cuid(),
  storeId: z.string().cuid(),
  notes: z.string().optional(),
  lines: z.array(lineSchema).min(1),
});

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const query = z
      .object({
        storeId: z.string().optional(),
        status: z.enum(['DRAFT', 'PENDING', 'APPROVED', 'RECEIVED']).optional(),
      })
      .parse(req.query);

    const orders = await prisma.purchaseOrder.findMany({
      where: {
        ...(canAccessAllStores(req.user!)
          ? {}
          : { storeId: { in: req.user!.storeIds } }),
        ...(query.storeId ? { storeId: query.storeId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        supplier: true,
        store: { select: { id: true, name: true, code: true } },
        createdBy: { select: { id: true, fullName: true } },
        lines: { include: { variant: { include: { product: true } } } },
      },
    });
    res.json({ purchaseOrders: orders });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const order = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: true,
        store: true,
        createdBy: { select: { id: true, fullName: true } },
        approvedBy: { select: { id: true, fullName: true } },
        lines: { include: { variant: { include: { product: true } } } },
      },
    });
    if (!order) throw new AppError(404, 'Purchase order not found');
    assertStoreAccess(req.user!, order.storeId);
    res.json({ purchaseOrder: order });
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('purchases.approve'), async (req, res, next) => {
  try {
    const data = poSchema.parse(req.body);
    assertStoreAccess(req.user!, data.storeId);

    const orderNumber = await generateDocumentNumber('PO');

    const order = await prisma.purchaseOrder.create({
      data: {
        orderNumber,
        supplierId: data.supplierId,
        storeId: data.storeId,
        status: 'DRAFT',
        notes: data.notes,
        createdById: req.user!.id,
        lines: {
          create: data.lines.map((l) => ({
            variantId: l.variantId,
            quantity: l.quantity,
            costPrice: new Prisma.Decimal(l.costPrice),
          })),
        },
      },
      include: {
        supplier: true,
        store: true,
        lines: { include: { variant: { include: { product: true } } } },
      },
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'PurchaseOrder',
      entityId: order.id,
      storeId: data.storeId,
      newValue: { orderNumber },
      ipAddress: req.ip,
    });

    res.status(201).json({ purchaseOrder: order });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/submit', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const order = await prisma.purchaseOrder.findUnique({ where: { id } });
    if (!order) throw new AppError(404, 'Purchase order not found');
    if (order.status !== 'DRAFT') throw new AppError(400, 'Only draft orders can be submitted');
    assertStoreAccess(req.user!, order.storeId);

    const updated = await prisma.purchaseOrder.update({
      where: { id },
      data: { status: 'PENDING', submittedAt: new Date() },
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'SUBMIT',
      entityType: 'PurchaseOrder',
      entityId: id,
      storeId: order.storeId,
      ipAddress: req.ip,
    });

    res.json({ purchaseOrder: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/approve', requirePermission('purchases.approve'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const order = await prisma.purchaseOrder.findUnique({ where: { id } });
    if (!order) throw new AppError(404, 'Purchase order not found');
    if (order.status !== 'PENDING') throw new AppError(400, 'Only pending orders can be approved');
    assertStoreAccess(req.user!, order.storeId);

    const updated = await prisma.purchaseOrder.update({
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
      entityType: 'PurchaseOrder',
      entityId: id,
      storeId: order.storeId,
      ipAddress: req.ip,
    });

    res.json({ purchaseOrder: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/receive', requirePermission('purchases.approve'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const body = z
      .object({
        invoiceNumber: z.string().optional(),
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

    const order = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { lines: true },
    });
    if (!order) throw new AppError(404, 'Purchase order not found');
    if (order.status !== 'APPROVED') {
      throw new AppError(400, 'Only approved orders can be received');
    }
    assertStoreAccess(req.user!, order.storeId);

    const receiveMap = new Map(
      body.lines?.map((l) => [l.lineId, l.receivedQuantity]) ?? []
    );

    await prisma.$transaction(async (tx) => {
      for (const line of order.lines) {
        const qty = receiveMap.get(line.id) ?? line.quantity - line.receivedQuantity;
        if (qty <= 0) continue;

        const maxReceivable = line.quantity - line.receivedQuantity;
        const toReceive = Math.min(qty, maxReceivable);
        if (toReceive <= 0) continue;

        await tx.purchaseOrderLine.update({
          where: { id: line.id },
          data: { receivedQuantity: line.receivedQuantity + toReceive },
        });

        await adjustStock(order.storeId, line.variantId, toReceive, tx);
      }

      await tx.purchaseOrder.update({
        where: { id },
        data: {
          status: 'RECEIVED',
          invoiceNumber: body.invoiceNumber ?? order.invoiceNumber,
          receivedAt: new Date(),
        },
      });
    });

    const updated = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { lines: { include: { variant: { include: { product: true } } } }, supplier: true },
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'RECEIVE',
      entityType: 'PurchaseOrder',
      entityId: id,
      storeId: order.storeId,
      newValue: { invoiceNumber: body.invoiceNumber },
      ipAddress: req.ip,
    });

    res.json({ purchaseOrder: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
