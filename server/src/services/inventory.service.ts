import { prisma } from '../lib/prisma.js';
import { effectiveReorderLevel } from './stock.service.js';

export async function getStoreInventoryMetrics(storeId: string) {
  const stocks = await prisma.storeStock.findMany({
    where: { storeId },
    include: {
      variant: {
        include: { product: true },
      },
    },
  });

  let currentStockValue = 0;
  for (const s of stocks) {
    if (s.quantity <= 0) continue;
    const cost = Number(s.variant.costPrice ?? s.variant.product.costPrice);
    currentStockValue += cost * s.quantity;
  }

  const lowStockAlerts = await getLowStockAlerts(storeId);
  const outOfStockCount = lowStockAlerts.filter((a) => a.status === 'OUT').length;
  const totalSkuCount = await prisma.productVariant.count({
    where: { product: { isActive: true } },
  });

  return {
    currentStockValue: Math.round(currentStockValue * 100) / 100,
    lowStockCount: lowStockAlerts.length,
    outOfStockCount,
    totalSkuCount,
  };
}

export async function getLowStockAlerts(storeId?: string) {
  const variants = await prisma.productVariant.findMany({
    where: { product: { isActive: true } },
    include: {
      product: {
        include: { department: true, subDepartment: true },
      },
      stockLevels: storeId ? { where: { storeId } } : true,
    },
  });

  const alerts: {
    storeId: string;
    variantId: string;
    productName: string;
    variantLabel: string;
    sku: string;
    quantity: number;
    reorderLevel: number;
    status: 'LOW' | 'OUT';
  }[] = [];

  for (const v of variants) {
    const reorder = effectiveReorderLevel(v.product.reorderLevel, v.reorderLevel);
    if (reorder <= 0) continue;

    const levels = storeId
      ? v.stockLevels.filter((s) => s.storeId === storeId)
      : v.stockLevels;

    if (storeId) {
      const qty = levels[0]?.quantity ?? 0;
      if (qty <= reorder) alerts.push(buildAlert(storeId, v, qty, reorder));
      continue;
    }

    for (const level of levels) {
      if (level.quantity <= reorder) {
        alerts.push(buildAlert(level.storeId, v, level.quantity, reorder));
      }
    }
  }

  return alerts.sort((a, b) => a.quantity - b.quantity);
}

function buildAlert(
  storeId: string,
  v: {
    id: string;
    sku: string;
    color: string | null;
    size: string | null;
    weight: string | null;
    model: string | null;
    product: { name: string; sku: string };
  },
  quantity: number,
  reorderLevel: number
) {
  const parts = [v.color, v.size, v.weight, v.model].filter(Boolean);
  const variantLabel = parts.length ? parts.join(' / ') : 'Default';
  return {
    storeId,
    variantId: v.id,
    productName: v.product.name,
    variantLabel,
    sku: v.sku,
    quantity,
    reorderLevel,
    status: quantity === 0 ? ('OUT' as const) : ('LOW' as const),
  };
}

export async function generateDocumentNumber(prefix: string): Promise<string> {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const base = `${prefix}-${date}`;
  const count = await prisma.$transaction(async (tx) => {
    const existing =
      prefix === 'PO'
        ? await tx.purchaseOrder.count({
            where: { orderNumber: { startsWith: base } },
          })
        : await tx.stockTransfer.count({
            where: { transferNumber: { startsWith: base } },
          });
    return existing + 1;
  });
  return `${base}-${String(count).padStart(4, '0')}`;
}
