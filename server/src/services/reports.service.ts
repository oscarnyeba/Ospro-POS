import { prisma } from '../lib/prisma.js';
import type { DateRange } from '../lib/reportFilters.js';
import { getLowStockAlerts } from './inventory.service.js';

export type StoreScope = { storeId?: string; storeIds?: string[] };

function saleWhere(scope: StoreScope, range: DateRange) {
  return {
    status: 'COMPLETED' as const,
    createdAt: { gte: range.start, lte: range.end },
    ...(scope.storeId
      ? { storeId: scope.storeId }
      : scope.storeIds?.length
        ? { storeId: { in: scope.storeIds } }
        : {}),
  };
}

export async function getSalesReport(scope: StoreScope, range: DateRange) {
  const where = saleWhere(scope, range);

  const sales = await prisma.sale.findMany({
    where,
    include: {
      store: { select: { id: true, name: true, code: true } },
      cashier: { select: { id: true, fullName: true } },
    },
  });

  const totalSales = sales.reduce((s, x) => s + Number(x.totalAmount), 0);
  const transactionCount = sales.length;
  const averageTicket = transactionCount > 0 ? totalSales / transactionCount : 0;

  const byStoreMap = new Map<string, { storeId: string; name: string; code: string; total: number; count: number }>();
  const byCashierMap = new Map<string, { cashierId: string; name: string; total: number; count: number }>();

  for (const sale of sales) {
    const storeKey = sale.storeId;
    const storeEntry = byStoreMap.get(storeKey) ?? {
      storeId: sale.store.id,
      name: sale.store.name,
      code: sale.store.code,
      total: 0,
      count: 0,
    };
    storeEntry.total += Number(sale.totalAmount);
    storeEntry.count += 1;
    byStoreMap.set(storeKey, storeEntry);

    const cashierKey = sale.cashierId;
    const cashierEntry = byCashierMap.get(cashierKey) ?? {
      cashierId: sale.cashier.id,
      name: sale.cashier.fullName,
      total: 0,
      count: 0,
    };
    cashierEntry.total += Number(sale.totalAmount);
    cashierEntry.count += 1;
    byCashierMap.set(cashierKey, cashierEntry);
  }

  return {
    period: range.label,
    totalSales: round2(totalSales),
    transactionCount,
    averageTicket: round2(averageTicket),
    byStore: [...byStoreMap.values()].sort((a, b) => b.total - a.total),
    byCashier: [...byCashierMap.values()].sort((a, b) => b.total - a.total),
  };
}

export async function getProfitReport(scope: StoreScope, range: DateRange) {
  const where = saleWhere(scope, range);

  const lines = await prisma.saleLine.findMany({
    where: { sale: where },
    include: {
      sale: { select: { storeId: true, store: { select: { name: true, code: true } } } },
      variant: { include: { product: { select: { id: true, name: true } } } },
    },
  });

  let revenue = 0;
  let cost = 0;

  const byStoreMap = new Map<string, { name: string; code: string; revenue: number; cost: number }>();
  const byProductMap = new Map<string, { productId: string; name: string; revenue: number; cost: number; qty: number }>();

  for (const line of lines) {
    const lineRev = Number(line.lineTotal);
    const lineCost = Number(line.costPrice) * line.quantity;
    revenue += lineRev;
    cost += lineCost;

    const store = line.sale.store;
    const se = byStoreMap.get(line.sale.storeId) ?? {
      name: store.name,
      code: store.code,
      revenue: 0,
      cost: 0,
    };
    se.revenue += lineRev;
    se.cost += lineCost;
    byStoreMap.set(line.sale.storeId, se);

    const pid = line.variant.product.id;
    const pe = byProductMap.get(pid) ?? {
      productId: pid,
      name: line.variant.product.name,
      revenue: 0,
      cost: 0,
      qty: 0,
    };
    pe.revenue += lineRev;
    pe.cost += lineCost;
    pe.qty += line.quantity;
    byProductMap.set(pid, pe);
  }

  const returnWhere = {
    createdAt: { gte: range.start, lte: range.end },
    ...(scope.storeId
      ? { storeId: scope.storeId }
      : scope.storeIds?.length
        ? { storeId: { in: scope.storeIds } }
        : {}),
  };

  const returns = await prisma.saleReturn.aggregate({
    where: returnWhere,
    _sum: { totalRefund: true, subtotal: true },
  });

  const refundTotal = Number(returns._sum.totalRefund ?? 0);
  const grossProfit = revenue - cost;
  const netProfit = grossProfit - refundTotal;

  return {
    period: range.label,
    revenue: round2(revenue),
    cost: round2(cost),
    grossProfit: round2(grossProfit),
    refunds: round2(refundTotal),
    netProfit: round2(netProfit),
    marginPercent: revenue > 0 ? round2((grossProfit / revenue) * 100) : 0,
    byStore: [...byStoreMap.entries()].map(([storeId, v]) => ({
      storeId,
      ...v,
      profit: round2(v.revenue - v.cost),
    })),
    byProduct: [...byProductMap.values()]
      .map((p) => ({
        ...p,
        profit: round2(p.revenue - p.cost),
        marginPercent: p.revenue > 0 ? round2(((p.revenue - p.cost) / p.revenue) * 100) : 0,
      }))
      .sort((a, b) => b.profit - a.profit),
  };
}

export async function getInventoryReport(
  scope: StoreScope,
  type: string,
  range?: DateRange
) {
  const storeId = scope.storeId;

  if (type === 'low') {
    const alerts = await getLowStockAlerts(storeId);
    return { type, items: alerts };
  }

  if (type === 'out') {
    const alerts = await getLowStockAlerts(storeId);
    const items = alerts
      .filter((a) => a.status === 'OUT')
      .map((a) => ({
        productName: a.productName,
        sku: a.sku,
        variantLabel: a.variantLabel,
        quantity: a.quantity,
        reorderLevel: a.reorderLevel,
        status: a.status,
      }));
    return { type, itemCount: items.length, items };
  }

  if (type === 'current') {
    const stocks = await prisma.storeStock.findMany({
      where: storeId ? { storeId } : scope.storeIds?.length ? { storeId: { in: scope.storeIds } } : {},
      include: {
        store: { select: { name: true, code: true } },
        variant: { include: { product: true } },
      },
    });

    const items = stocks.map((s) => {
      const cost = Number(s.variant.costPrice ?? s.variant.product.costPrice);
      return {
        storeCode: s.store.code,
        productName: s.variant.product.name,
        sku: s.variant.sku,
        quantity: s.quantity,
        unitCost: cost,
        value: round2(cost * s.quantity),
        reorderLevel: s.variant.reorderLevel ?? s.variant.product.reorderLevel,
      };
    });

    const totalValue = items.reduce((sum, i) => sum + i.value, 0);
    return { type, totalValue: round2(totalValue), itemCount: items.length, items };
  }

  if ((type === 'fast' || type === 'slow' || type === 'dead') && range) {
    const saleWhereClause = saleWhere(scope, range);

    const sold = await prisma.saleLine.groupBy({
      by: ['variantId'],
      where: { sale: saleWhereClause },
      _sum: { quantity: true },
      _count: true,
    });

    const soldMap = new Map(
      sold.map((s) => [s.variantId, s._sum.quantity ?? 0])
    );

    const stocks = await prisma.storeStock.findMany({
      where: storeId ? { storeId } : scope.storeIds?.length ? { storeId: { in: scope.storeIds } } : {},
      include: { variant: { include: { product: true } }, store: true },
    });

    if (type === 'fast') {
      const items = stocks
        .map((s) => ({
          productName: s.variant.product.name,
          sku: s.variant.sku,
          storeCode: s.store.code,
          quantitySold: soldMap.get(s.variantId) ?? 0,
          stockOnHand: s.quantity,
        }))
        .filter((i) => i.quantitySold > 0)
        .sort((a, b) => b.quantitySold - a.quantitySold)
        .slice(0, 25);
      return { type, items };
    }

    if (type === 'slow') {
      const items = stocks
        .map((s) => ({
          productName: s.variant.product.name,
          sku: s.variant.sku,
          storeCode: s.store.code,
          quantitySold: soldMap.get(s.variantId) ?? 0,
          stockOnHand: s.quantity,
        }))
        .filter((i) => i.stockOnHand > 0)
        .sort((a, b) => a.quantitySold - b.quantitySold)
        .slice(0, 25);
      return { type, items };
    }

    if (type === 'dead') {
      const items = stocks
        .filter((s) => s.quantity > 0 && (soldMap.get(s.variantId) ?? 0) === 0)
        .map((s) => {
          const cost = Number(s.variant.costPrice ?? s.variant.product.costPrice);
          return {
            productName: s.variant.product.name,
            sku: s.variant.sku,
            storeCode: s.store.code,
            stockOnHand: s.quantity,
            tiedUpValue: round2(cost * s.quantity),
          };
        })
        .sort((a, b) => b.tiedUpValue - a.tiedUpValue);
      return { type, items };
    }
  }

  return { type, items: [] };
}

export async function getTransfersReport(scope: StoreScope, status?: string) {
  const transfers = await prisma.stockTransfer.findMany({
    where: {
      ...(status ? { status: status as never } : {}),
      ...(scope.storeId
        ? { OR: [{ fromStoreId: scope.storeId }, { toStoreId: scope.storeId }] }
        : scope.storeIds?.length
          ? {
              OR: [
                { fromStoreId: { in: scope.storeIds } },
                { toStoreId: { in: scope.storeIds } },
              ],
            }
          : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      fromStore: { select: { code: true, name: true } },
      toStore: { select: { code: true, name: true } },
      requestedBy: { select: { fullName: true } },
      lines: true,
    },
  });

  const pending = transfers.filter((t) => ['PENDING', 'APPROVED', 'DISPATCHED'].includes(t.status));
  const completed = transfers.filter((t) => t.status === 'RECEIVED');

  return {
    total: transfers.length,
    pendingCount: pending.length,
    completedCount: completed.length,
    transfers: transfers.map((t) => ({
      transferNumber: t.transferNumber,
      from: t.fromStore.code,
      to: t.toStore.code,
      status: t.status,
      lineCount: t.lines.length,
      requestedBy: t.requestedBy.fullName,
      createdAt: t.createdAt,
    })),
  };
}

export async function getSuppliersReport(scope: StoreScope, range: DateRange, supplierId?: string) {
  const orders = await prisma.purchaseOrder.findMany({
    where: {
      ...(supplierId ? { supplierId } : {}),
      ...(scope.storeId
        ? { storeId: scope.storeId }
        : scope.storeIds?.length
          ? { storeId: { in: scope.storeIds } }
          : {}),
      createdAt: { gte: range.start, lte: range.end },
    },
    include: {
      supplier: true,
      store: { select: { code: true } },
      lines: true,
    },
  });

  const bySupplier = new Map<
    string,
    { supplierId: string; name: string; orderCount: number; totalSpent: number; outstanding: number }
  >();

  for (const po of orders) {
    const spent = po.lines.reduce(
      (s, l) => s + Number(l.costPrice) * l.quantity,
      0
    );
    const entry = bySupplier.get(po.supplierId) ?? {
      supplierId: po.supplierId,
      name: po.supplier.name,
      orderCount: 0,
      totalSpent: 0,
      outstanding: 0,
    };
    entry.orderCount += 1;
    if (po.status === 'RECEIVED') entry.totalSpent += spent;
    if (po.status === 'APPROVED') entry.outstanding += spent;
    bySupplier.set(po.supplierId, entry);
  }

  return {
    period: range.label,
    suppliers: [...bySupplier.values()].sort((a, b) => b.totalSpent - a.totalSpent),
    recentOrders: orders.slice(0, 20).map((po) => ({
      orderNumber: po.orderNumber,
      supplier: po.supplier.name,
      store: po.store.code,
      status: po.status,
      total: round2(po.lines.reduce((s, l) => s + Number(l.costPrice) * l.quantity, 0)),
      createdAt: po.createdAt,
    })),
  };
}

export async function getActivityReport(
  scope: StoreScope,
  range: DateRange,
  type: string
) {
  if (type === 'voids') {
    const voided = await prisma.sale.findMany({
      where: {
        status: 'VOIDED',
        voidedAt: { gte: range.start, lte: range.end },
        ...(scope.storeId
          ? { storeId: scope.storeId }
          : scope.storeIds?.length
            ? { storeId: { in: scope.storeIds } }
            : {}),
      },
      include: {
        cashier: { select: { fullName: true } },
        voidedBy: { select: { fullName: true } },
        store: { select: { code: true } },
      },
      orderBy: { voidedAt: 'desc' },
      take: 50,
    });

    return {
      type,
      items: voided.map((s) => ({
        receiptNumber: s.receiptNumber,
        store: s.store.code,
        amount: Number(s.totalAmount),
        cashier: s.cashier.fullName,
        voidedBy: s.voidedBy?.fullName,
        voidedAt: s.voidedAt,
      })),
    };
  }

  if (type === 'audit') {
    const logs = await prisma.auditLog.findMany({
      where: {
        createdAt: { gte: range.start, lte: range.end },
        ...(scope.storeId ? { storeId: scope.storeId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { user: { select: { fullName: true, username: true } } },
    });

    return {
      type,
      items: logs.map((l) => ({
        action: l.action,
        entityType: l.entityType,
        user: l.user?.fullName ?? '—',
        createdAt: l.createdAt,
      })),
    };
  }

  const salesReport = await getSalesReport(scope, range);
  return {
    type: 'cashier',
    items: salesReport.byCashier,
  };
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}
