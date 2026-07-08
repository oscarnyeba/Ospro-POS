import { prisma } from '../lib/prisma.js';

export function getTaxRate(): number {
  const rate = Number(process.env.TAX_RATE ?? '0.1');
  return Number.isFinite(rate) && rate >= 0 ? rate : 0;
}

export function variantLabel(v: {
  color?: string | null;
  size?: string | null;
  weight?: string | null;
  model?: string | null;
}) {
  const parts = [v.color, v.size, v.weight, v.model].filter(Boolean);
  return parts.length ? parts.join(' / ') : 'Default';
}

export async function generateReceiptNumber(): Promise<string> {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const base = `RCP-${date}`;
  const count = await prisma.sale.count({
    where: { receiptNumber: { startsWith: base } },
  });
  return `${base}-${String(count + 1).padStart(4, '0')}`;
}

export async function generateReturnNumber(): Promise<string> {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const base = `RET-${date}`;
  const count = await prisma.saleReturn.count({
    where: { returnNumber: { startsWith: base } },
  });
  return `${base}-${String(count + 1).padStart(4, '0')}`;
}

export type LineInput = {
  variantId: string;
  quantity: number;
  unitPrice?: number;
  discountAmount?: number;
};

export function calculateSaleTotals(
  lines: { quantity: number; unitPrice: number; discountAmount: number }[],
  saleDiscount = 0
) {
  const subtotal = lines.reduce(
    (sum, l) => sum + l.quantity * l.unitPrice - l.discountAmount,
    0
  );
  const afterDiscount = Math.max(0, subtotal - saleDiscount);
  const taxAmount = Math.round(afterDiscount * getTaxRate() * 100) / 100;
  const totalAmount = Math.round((afterDiscount + taxAmount) * 100) / 100;
  return { subtotal, discountAmount: saleDiscount, taxAmount, totalAmount };
}

export async function getStoreSalesMetrics(storeId: string) {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [daily, monthly] = await Promise.all([
    prisma.sale.aggregate({
      where: {
        storeId,
        status: 'COMPLETED',
        createdAt: { gte: startOfDay },
      },
      _sum: { totalAmount: true },
    }),
    prisma.sale.aggregate({
      where: {
        storeId,
        status: 'COMPLETED',
        createdAt: { gte: startOfMonth },
      },
      _sum: { totalAmount: true },
    }),
  ]);

  return {
    dailySales: Number(daily._sum.totalAmount ?? 0),
    monthlySales: Number(monthly._sum.totalAmount ?? 0),
  };
}
