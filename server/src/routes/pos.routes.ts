import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { createAuditLog } from '../services/audit.service.js';
import { assertStoreAccess } from '../lib/storeAccess.js';
import { adjustStock, getStockQuantity } from '../services/stock.service.js';
import {
  calculateSaleTotals,
  generateReceiptNumber,
  generateReturnNumber,
  getTaxRate,
  variantLabel,
} from '../services/pos.service.js';
import { buildReceiptPdf } from '../services/receipt.service.js';

const router = Router();

router.use(requireAuth);

router.get('/lookup', async (req, res, next) => {
  try {
    const { storeId, q, barcode } = z
      .object({
        storeId: z.string().cuid(),
        q: z.string().optional(),
        barcode: z.string().optional(),
      })
      .parse(req.query);

    assertStoreAccess(req.user!, storeId);

    const store = await prisma.store.findUnique({ where: { id: storeId } });
    if (!store || store.status !== 'ACTIVE') {
      throw new AppError(400, 'Store is inactive and cannot process sales');
    }

    const search = barcode ?? q;
    if (!search) throw new AppError(400, 'Search query or barcode required');

    const variants = await prisma.productVariant.findMany({
      where: {
        product: { isActive: true },
        OR: [
          { barcode: { equals: search, mode: 'insensitive' } },
          { sku: { equals: search, mode: 'insensitive' } },
          { product: { barcode: { equals: search, mode: 'insensitive' } } },
          { product: { sku: { equals: search, mode: 'insensitive' } } },
          { product: { name: { contains: search, mode: 'insensitive' } } },
        ],
      },
      include: { product: true },
      take: 20,
    });

    const items = await Promise.all(
      variants.map(async (v) => {
        const qty = await getStockQuantity(storeId, v.id);
        const unitPrice = Number(v.sellingPrice ?? v.product.sellingPrice);
        return {
          variantId: v.id,
          productName: v.product.name,
          variantLabel: variantLabel(v),
          sku: v.sku,
          barcode: v.barcode ?? v.product.barcode,
          unitPrice,
          availableStock: qty,
          canSell: qty > 0,
        };
      })
    );

    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.get('/shifts/current', async (req, res, next) => {
  try {
    const { storeId } = z.object({ storeId: z.string().cuid() }).parse(req.query);
    assertStoreAccess(req.user!, storeId);

    const shift = await prisma.cashierShift.findFirst({
      where: {
        storeId,
        cashierId: req.user!.id,
        status: 'OPEN',
      },
      include: {
        cashier: { select: { id: true, fullName: true } },
        store: { select: { id: true, name: true, code: true } },
      },
    });

    res.json({ shift });
  } catch (err) {
    next(err);
  }
});

router.post('/shifts/open', async (req, res, next) => {
  try {
    const { storeId, openingFloat } = z
      .object({
        storeId: z.string().cuid(),
        openingFloat: z.coerce.number().min(0),
      })
      .parse(req.body);

    assertStoreAccess(req.user!, storeId);

    const store = await prisma.store.findUnique({ where: { id: storeId } });
    if (!store || store.status !== 'ACTIVE') {
      throw new AppError(400, 'Store is inactive');
    }

    const existing = await prisma.cashierShift.findFirst({
      where: { storeId, cashierId: req.user!.id, status: 'OPEN' },
    });
    if (existing) throw new AppError(409, 'You already have an open shift');

    const shift = await prisma.cashierShift.create({
      data: {
        storeId,
        cashierId: req.user!.id,
        openingFloat: new Prisma.Decimal(openingFloat),
      },
      include: {
        cashier: { select: { fullName: true } },
        store: { select: { name: true, code: true } },
      },
    });

    res.status(201).json({ shift });
  } catch (err) {
    next(err);
  }
});

router.post('/shifts/:id/close', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { closingFloat } = z
      .object({ closingFloat: z.coerce.number().min(0) })
      .parse(req.body);

    const shift = await prisma.cashierShift.findUnique({ where: { id } });
    if (!shift) throw new AppError(404, 'Shift not found');
    if (shift.cashierId !== req.user!.id) {
      throw new AppError(403, 'You can only close your own shift');
    }
    if (shift.status !== 'OPEN') throw new AppError(400, 'Shift is already closed');

    const expectedCash = Number(shift.openingFloat) + Number(shift.cashSales);
    const cashVariance = closingFloat - expectedCash;

    const updated = await prisma.cashierShift.update({
      where: { id },
      data: {
        status: 'CLOSED',
        closingFloat: new Prisma.Decimal(closingFloat),
        expectedCash: new Prisma.Decimal(expectedCash),
        cashVariance: new Prisma.Decimal(cashVariance),
        closedAt: new Date(),
      },
    });

    res.json({ shift: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/shifts', async (req, res, next) => {
  try {
    const { storeId } = z.object({ storeId: z.string().cuid().optional() }).parse(req.query);

    const shifts = await prisma.cashierShift.findMany({
      where: {
        ...(storeId ? { storeId } : {}),
        cashierId: req.user!.id,
      },
      orderBy: { openedAt: 'desc' },
      take: 30,
      include: {
        store: { select: { name: true, code: true } },
      },
    });

    res.json({ shifts });
  } catch (err) {
    next(err);
  }
});

const saleLineSchema = z.object({
  variantId: z.string().cuid(),
  quantity: z.coerce.number().int().positive(),
  unitPrice: z.coerce.number().min(0).optional(),
  discountAmount: z.coerce.number().min(0).default(0),
});

router.post('/sales', async (req, res, next) => {
  try {
    const body = z
      .object({
        storeId: z.string().cuid(),
        shiftId: z.string().cuid(),
        discountAmount: z.coerce.number().min(0).default(0),
        notes: z.string().optional(),
        lines: z.array(saleLineSchema).min(1),
        payments: z
          .array(
            z.object({
              method: z.enum(['CASH', 'MOBILE_MONEY', 'BANK_TRANSFER', 'CARD']),
              amount: z.coerce.number().positive(),
              reference: z.string().optional(),
            })
          )
          .min(1),
      })
      .parse(req.body);

    assertStoreAccess(req.user!, body.storeId);

    const shift = await prisma.cashierShift.findUnique({ where: { id: body.shiftId } });
    if (!shift || shift.status !== 'OPEN') {
      throw new AppError(400, 'A valid open shift is required');
    }
    if (shift.cashierId !== req.user!.id) {
      throw new AppError(403, 'Sale must use your own open shift');
    }
    if (shift.storeId !== body.storeId) {
      throw new AppError(400, 'Shift does not match store');
    }

    const store = await prisma.store.findUnique({ where: { id: body.storeId } });
    if (!store || store.status !== 'ACTIVE') {
      throw new AppError(400, 'Store is inactive');
    }

    const resolvedLines: {
      variantId: string;
      quantity: number;
      unitPrice: number;
      discountAmount: number;
      productName: string;
      variantLabel: string;
      sku: string;
      costPrice: number;
      lineTotal: number;
    }[] = [];

    for (const line of body.lines) {
      const variant = await prisma.productVariant.findUnique({
        where: { id: line.variantId },
        include: { product: true },
      });
      if (!variant || !variant.product.isActive) {
        throw new AppError(400, `Product not available: ${line.variantId}`);
      }

      const available = await getStockQuantity(body.storeId, line.variantId);
      if (available < line.quantity) {
        throw new AppError(
          400,
          `Insufficient stock for ${variant.product.name}. Available: ${available}, requested: ${line.quantity}`
        );
      }

      const unitPrice = line.unitPrice ?? Number(variant.sellingPrice ?? variant.product.sellingPrice);
      const lineTotal = line.quantity * unitPrice - line.discountAmount;

      resolvedLines.push({
        variantId: line.variantId,
        quantity: line.quantity,
        unitPrice,
        discountAmount: line.discountAmount,
        productName: variant.product.name,
        variantLabel: variantLabel(variant),
        sku: variant.sku,
        costPrice: Number(variant.costPrice ?? variant.product.costPrice),
        lineTotal,
      });
    }

    const totals = calculateSaleTotals(resolvedLines, body.discountAmount);
    const paymentSum = body.payments.reduce((s, p) => s + p.amount, 0);
    if (Math.abs(paymentSum - totals.totalAmount) > 0.02) {
      throw new AppError(
        400,
        `Payment total ($${paymentSum.toFixed(2)}) must equal sale total ($${totals.totalAmount.toFixed(2)})`
      );
    }

    const receiptNumber = await generateReceiptNumber();
    const cashPayment = body.payments
      .filter((p) => p.method === 'CASH')
      .reduce((s, p) => s + p.amount, 0);

    const sale = await prisma.$transaction(async (tx) => {
      const created = await tx.sale.create({
        data: {
          receiptNumber,
          storeId: body.storeId,
          shiftId: body.shiftId,
          cashierId: req.user!.id,
          subtotal: new Prisma.Decimal(totals.subtotal),
          discountAmount: new Prisma.Decimal(totals.discountAmount),
          taxAmount: new Prisma.Decimal(totals.taxAmount),
          totalAmount: new Prisma.Decimal(totals.totalAmount),
          notes: body.notes,
          lines: {
            create: resolvedLines.map((l) => ({
              variantId: l.variantId,
              productName: l.productName,
              variantLabel: l.variantLabel,
              sku: l.sku,
              quantity: l.quantity,
              unitPrice: new Prisma.Decimal(l.unitPrice),
              discountAmount: new Prisma.Decimal(l.discountAmount),
              lineTotal: new Prisma.Decimal(l.lineTotal),
              costPrice: new Prisma.Decimal(l.costPrice),
            })),
          },
          payments: {
            create: body.payments.map((p) => ({
              method: p.method,
              amount: new Prisma.Decimal(p.amount),
              reference: p.reference,
            })),
          },
        },
        include: {
          lines: true,
          payments: true,
          cashier: { select: { fullName: true } },
          store: true,
        },
      });

      for (const line of resolvedLines) {
        await adjustStock(body.storeId, line.variantId, -line.quantity, tx);
      }

      await tx.cashierShift.update({
        where: { id: body.shiftId },
        data: {
          salesTotal: { increment: totals.totalAmount },
          cashSales: { increment: cashPayment },
        },
      });

      return created;
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'SALE',
      entityType: 'Sale',
      entityId: sale.id,
      storeId: body.storeId,
      newValue: { receiptNumber, total: totals.totalAmount },
      ipAddress: req.ip,
    });

    res.status(201).json({
      sale,
      taxRate: getTaxRate(),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/sales', async (req, res, next) => {
  try {
    const query = z
      .object({
        storeId: z.string().cuid().optional(),
        shiftId: z.string().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
        limit: z.coerce.number().int().max(100).default(50),
      })
      .parse(req.query);

    if (query.storeId) assertStoreAccess(req.user!, query.storeId);

    const sales = await prisma.sale.findMany({
      where: {
        ...(query.storeId ? { storeId: query.storeId } : {}),
        ...(query.shiftId ? { shiftId: query.shiftId } : {}),
        ...(query.from || query.to
          ? {
              createdAt: {
                ...(query.from ? { gte: new Date(query.from) } : {}),
                ...(query.to ? { lte: new Date(query.to) } : {}),
              },
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: query.limit,
      include: {
        cashier: { select: { fullName: true } },
        store: { select: { name: true, code: true } },
        lines: true,
        payments: true,
      },
    });

    res.json({ sales });
  } catch (err) {
    next(err);
  }
});

router.get('/sales/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const sale = await prisma.sale.findUnique({
      where: { id },
      include: {
        cashier: { select: { fullName: true } },
        store: true,
        lines: true,
        payments: true,
        returns: { include: { lines: true } },
      },
    });
    if (!sale) throw new AppError(404, 'Sale not found');
    assertStoreAccess(req.user!, sale.storeId);
    res.json({ sale });
  } catch (err) {
    next(err);
  }
});

router.get('/sales/:id/receipt', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const sale = await prisma.sale.findUnique({
      where: { id },
      include: {
        cashier: { select: { fullName: true } },
        store: true,
        lines: true,
        payments: true,
      },
    });
    if (!sale) throw new AppError(404, 'Sale not found');
    assertStoreAccess(req.user!, sale.storeId);

    const pdf = await buildReceiptPdf(sale);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${sale.receiptNumber}.pdf"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

router.post('/sales/:id/void', requirePermission('sales.void'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { reason } = z.object({ reason: z.string().optional() }).parse(req.body);

    const sale = await prisma.sale.findUnique({
      where: { id },
      include: { lines: true, shift: true },
    });
    if (!sale) throw new AppError(404, 'Sale not found');
    if (sale.status === 'VOIDED') throw new AppError(400, 'Sale is already voided');
    assertStoreAccess(req.user!, sale.storeId);

    const cashRefund = await prisma.salePayment.aggregate({
      where: { saleId: id, method: 'CASH' },
      _sum: { amount: true },
    });

    await prisma.$transaction(async (tx) => {
      for (const line of sale.lines) {
        const restoreQty = line.quantity - line.returnedQty;
        if (restoreQty > 0) {
          await adjustStock(sale.storeId, line.variantId, restoreQty, tx);
        }
      }

      await tx.sale.update({
        where: { id },
        data: {
          status: 'VOIDED',
          voidedAt: new Date(),
          voidedById: req.user!.id,
          notes: reason ? `${sale.notes ?? ''}\nVOID: ${reason}`.trim() : sale.notes,
        },
      });

      if (sale.shift.status === 'OPEN') {
        await tx.cashierShift.update({
          where: { id: sale.shiftId },
          data: {
            salesTotal: { decrement: Number(sale.totalAmount) },
            cashSales: { decrement: Number(cashRefund._sum.amount ?? 0) },
          },
        });
      }
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'VOID',
      entityType: 'Sale',
      entityId: id,
      storeId: sale.storeId,
      ipAddress: req.ip,
    });

    res.json({ message: 'Sale voided' });
  } catch (err) {
    next(err);
  }
});

router.post('/returns', async (req, res, next) => {
  try {
    const body = z
      .object({
        saleId: z.string().cuid(),
        type: z.enum(['REFUND', 'EXCHANGE']),
        reason: z.string().optional(),
        lines: z
          .array(
            z.object({
              saleLineId: z.string().cuid(),
              quantity: z.coerce.number().int().positive(),
            })
          )
          .min(1),
      })
      .parse(req.body);

    const sale = await prisma.sale.findUnique({
      where: { id: body.saleId },
      include: { lines: true },
    });
    if (!sale) throw new AppError(404, 'Sale not found');
    if (sale.status === 'VOIDED') throw new AppError(400, 'Cannot return a voided sale');
    assertStoreAccess(req.user!, sale.storeId);

    const returnLines: {
      saleLineId: string;
      variantId: string;
      quantity: number;
      refundAmount: number;
    }[] = [];

    let subtotal = 0;

    for (const reqLine of body.lines) {
      const saleLine = sale.lines.find((l) => l.id === reqLine.saleLineId);
      if (!saleLine) throw new AppError(400, 'Invalid sale line');

      const maxReturn = saleLine.quantity - saleLine.returnedQty;
      if (reqLine.quantity > maxReturn) {
        throw new AppError(
          400,
          `Cannot return ${reqLine.quantity} of ${saleLine.productName}. Max returnable: ${maxReturn}`
        );
      }

      const unitRefund = Number(saleLine.lineTotal) / saleLine.quantity;
      const refundAmount = unitRefund * reqLine.quantity;
      subtotal += refundAmount;

      returnLines.push({
        saleLineId: saleLine.id,
        variantId: saleLine.variantId,
        quantity: reqLine.quantity,
        refundAmount,
      });
    }

    const totalRefund = body.type === 'REFUND' ? subtotal : 0;
    const returnNumber = await generateReturnNumber();

    const saleReturn = await prisma.$transaction(async (tx) => {
      const created = await tx.saleReturn.create({
        data: {
          returnNumber,
          saleId: sale.id,
          storeId: sale.storeId,
          processedById: req.user!.id,
          type: body.type,
          subtotal: new Prisma.Decimal(subtotal),
          totalRefund: new Prisma.Decimal(totalRefund),
          reason: body.reason,
          lines: {
            create: returnLines.map((l) => ({
              saleLineId: l.saleLineId,
              variantId: l.variantId,
              quantity: l.quantity,
              refundAmount: new Prisma.Decimal(l.refundAmount),
            })),
          },
        },
        include: { lines: true, sale: { select: { receiptNumber: true } } },
      });

      for (const line of returnLines) {
        await adjustStock(sale.storeId, line.variantId, line.quantity, tx);
        await tx.saleLine.update({
          where: { id: line.saleLineId },
          data: { returnedQty: { increment: line.quantity } },
        });
      }

      return created;
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'RETURN',
      entityType: 'SaleReturn',
      entityId: saleReturn.id,
      storeId: sale.storeId,
      newValue: { returnNumber, totalRefund },
      ipAddress: req.ip,
    });

    res.status(201).json({ saleReturn });
  } catch (err) {
    next(err);
  }
});

router.get('/returns', async (req, res, next) => {
  try {
    const { storeId } = z.object({ storeId: z.string().cuid().optional() }).parse(req.query);
    if (storeId) assertStoreAccess(req.user!, storeId);

    const returns = await prisma.saleReturn.findMany({
      where: storeId ? { storeId } : {},
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        sale: { select: { receiptNumber: true } },
        processedBy: { select: { fullName: true } },
        lines: true,
      },
    });

    res.json({ returns });
  } catch (err) {
    next(err);
  }
});

export default router;
