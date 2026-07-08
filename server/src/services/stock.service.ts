import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';

type Tx = Prisma.TransactionClient;

export async function getStockQuantity(
  storeId: string,
  variantId: string,
  tx: Tx = prisma
): Promise<number> {
  const row = await tx.storeStock.findUnique({
    where: { storeId_variantId: { storeId, variantId } },
  });
  return row?.quantity ?? 0;
}

export async function adjustStock(
  storeId: string,
  variantId: string,
  delta: number,
  tx: Tx = prisma
): Promise<number> {
  const current = await getStockQuantity(storeId, variantId, tx);
  const next = current + delta;
  if (next < 0) {
    throw new AppError(400, 'Insufficient stock for this operation');
  }

  await tx.storeStock.upsert({
    where: { storeId_variantId: { storeId, variantId } },
    create: { storeId, variantId, quantity: next },
    update: { quantity: next },
  });

  return next;
}

export async function setStock(
  storeId: string,
  variantId: string,
  quantity: number,
  tx: Tx = prisma
): Promise<number> {
  if (quantity < 0) throw new AppError(400, 'Stock quantity cannot be negative');

  await tx.storeStock.upsert({
    where: { storeId_variantId: { storeId, variantId } },
    create: { storeId, variantId, quantity },
    update: { quantity },
  });

  return quantity;
}

export function effectiveReorderLevel(
  productReorder: number,
  variantReorder: number | null | undefined
): number {
  return variantReorder ?? productReorder;
}
