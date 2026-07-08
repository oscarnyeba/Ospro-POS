import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { createAuditLog } from '../services/audit.service.js';
import { getStockQuantity } from '../services/stock.service.js';
import { assertStoreAccess, resolveStoreId } from '../lib/storeAccess.js';

const router = Router();

const decimal = z.coerce.number().min(0);

const variantSchema = z.object({
  sku: z.string().min(1).optional(),
  barcode: z.string().optional(),
  color: z.string().optional(),
  size: z.string().optional(),
  weight: z.string().optional(),
  model: z.string().optional(),
  costPrice: decimal.optional(),
  sellingPrice: decimal.optional(),
  reorderLevel: z.coerce.number().int().min(0).optional(),
  initialStock: z.coerce.number().int().min(0).optional(),
});

const productSchema = z.object({
  name: z.string().min(1),
  sku: z.string().min(1),
  barcode: z.string().optional(),
  departmentId: z.string().cuid().optional().nullable(),
  subDepartmentId: z.string().cuid().optional().nullable(),
  costPrice: decimal,
  sellingPrice: decimal,
  reorderLevel: z.coerce.number().int().min(0).default(0),
  imageUrl: z.string().url().optional().or(z.literal('')),
  isActive: z.boolean().default(true),
  variants: z.array(variantSchema).optional(),
  storeId: z.string().cuid().optional(),
});

function variantLabel(v: { color?: string | null; size?: string | null; weight?: string | null; model?: string | null }) {
  const parts = [v.color, v.size, v.weight, v.model].filter(Boolean);
  return parts.length ? parts.join(' / ') : 'Default';
}

router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const query = z
      .object({
        search: z.string().optional(),
        departmentId: z.string().optional(),
        storeId: z.string().optional(),
        lowStock: z.coerce.boolean().optional(),
      })
      .parse(req.query);

    const storeId = query.storeId ? resolveStoreId(req.user!, query.storeId) : undefined;

    const products = await prisma.product.findMany({
      where: {
        ...(query.departmentId ? { departmentId: query.departmentId } : {}),
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' } },
                { sku: { contains: query.search, mode: 'insensitive' } },
                { barcode: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
      include: {
        department: true,
        subDepartment: true,
        variants: {
          include: storeId
            ? { stockLevels: { where: { storeId } } }
            : { stockLevels: true },
        },
      },
    });

    const mapped = await Promise.all(
      products.map(async (p) => {
        const variants = await Promise.all(
          p.variants.map(async (v) => {
            const qty = storeId
              ? await getStockQuantity(storeId, v.id)
              : v.stockLevels.reduce((s, l) => s + l.quantity, 0);
            const reorder = v.reorderLevel ?? p.reorderLevel;
            return {
              id: v.id,
              sku: v.sku,
              barcode: v.barcode,
              label: variantLabel(v),
              color: v.color,
              size: v.size,
              weight: v.weight,
              model: v.model,
              costPrice: Number(v.costPrice ?? p.costPrice),
              sellingPrice: Number(v.sellingPrice ?? p.sellingPrice),
              reorderLevel: reorder,
              quantity: qty,
              isLowStock: reorder > 0 && qty <= reorder,
            };
          })
        );

        if (query.lowStock && !variants.some((v) => v.isLowStock)) return null;

        return {
          id: p.id,
          name: p.name,
          sku: p.sku,
          barcode: p.barcode,
          department: p.department,
          subDepartment: p.subDepartment,
          costPrice: Number(p.costPrice),
          sellingPrice: Number(p.sellingPrice),
          reorderLevel: p.reorderLevel,
          imageUrl: p.imageUrl,
          isActive: p.isActive,
          variants,
        };
      })
    );

    res.json({ products: mapped.filter(Boolean) });
  } catch (err) {
    next(err);
  }
});

router.get('/stock/by-store', async (req, res, next) => {
  try {
    const { storeId } = z.object({ storeId: z.string().cuid() }).parse(req.query);
    assertStoreAccess(req.user!, storeId);

    const stock = await prisma.storeStock.findMany({
      where: { storeId },
      include: {
        variant: { include: { product: { include: { department: true } } } },
      },
      orderBy: { variant: { product: { name: 'asc' } } },
    });

    res.json({
      stock: stock.map((s) => ({
        variantId: s.variantId,
        productName: s.variant.product.name,
        variantLabel: variantLabel(s.variant),
        sku: s.variant.sku,
        quantity: s.quantity,
        costPrice: Number(s.variant.costPrice ?? s.variant.product.costPrice),
        value: Number(s.variant.costPrice ?? s.variant.product.costPrice) * s.quantity,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        department: true,
        subDepartment: true,
        variants: { include: { stockLevels: { include: { store: true } } } },
      },
    });
    if (!product) throw new AppError(404, 'Product not found');
    res.json({ product });
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('products.create'), async (req, res, next) => {
  try {
    const data = productSchema.parse(req.body);
    const storeId = data.storeId ? resolveStoreId(req.user!, data.storeId) : undefined;

    const existing = await prisma.product.findFirst({
      where: { OR: [{ sku: data.sku }, ...(data.barcode ? [{ barcode: data.barcode }] : [])] },
    });
    if (existing) throw new AppError(409, 'SKU or barcode already exists');

    const variantsInput = data.variants?.length
      ? data.variants
      : [{ sku: data.sku, barcode: data.barcode, initialStock: 0 }];

    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          name: data.name,
          sku: data.sku,
          barcode: data.barcode || null,
          departmentId: data.departmentId,
          subDepartmentId: data.subDepartmentId,
          costPrice: new Prisma.Decimal(data.costPrice),
          sellingPrice: new Prisma.Decimal(data.sellingPrice),
          reorderLevel: data.reorderLevel,
          imageUrl: data.imageUrl || null,
          isActive: data.isActive,
        },
      });

      for (let i = 0; i < variantsInput.length; i++) {
        const v = variantsInput[i];
        const variantSku = v.sku ?? (i === 0 ? data.sku : `${data.sku}-${i + 1}`);
        const variant = await tx.productVariant.create({
          data: {
            productId: created.id,
            sku: variantSku,
            barcode: v.barcode || null,
            color: v.color || null,
            size: v.size || null,
            weight: v.weight || null,
            model: v.model || null,
            costPrice: v.costPrice != null ? new Prisma.Decimal(v.costPrice) : null,
            sellingPrice: v.sellingPrice != null ? new Prisma.Decimal(v.sellingPrice) : null,
            reorderLevel: v.reorderLevel,
          },
        });

        if (storeId && v.initialStock && v.initialStock > 0) {
          await tx.storeStock.create({
            data: { storeId, variantId: variant.id, quantity: v.initialStock },
          });
        }
      }

      return tx.product.findUniqueOrThrow({
        where: { id: created.id },
        include: { variants: true, department: true, subDepartment: true },
      });
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'Product',
      entityId: product.id,
      storeId,
      newValue: { name: product.name, sku: product.sku },
      ipAddress: req.ip,
    });

    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requirePermission('products.edit'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const data = productSchema.partial().parse(req.body);
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'Product not found');

    const product = await prisma.product.update({
      where: { id },
      data: {
        name: data.name,
        sku: data.sku,
        barcode: data.barcode === '' ? null : data.barcode,
        departmentId: data.departmentId,
        subDepartmentId: data.subDepartmentId,
        costPrice: data.costPrice != null ? new Prisma.Decimal(data.costPrice) : undefined,
        sellingPrice: data.sellingPrice != null ? new Prisma.Decimal(data.sellingPrice) : undefined,
        reorderLevel: data.reorderLevel,
        imageUrl: data.imageUrl === '' ? null : data.imageUrl,
        isActive: data.isActive,
      },
      include: { variants: true, department: true, subDepartment: true },
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'Product',
      entityId: id,
      previousValue: { name: existing.name },
      newValue: data,
      ipAddress: req.ip,
    });

    res.json({ product });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/variants', requirePermission('products.create'), async (req, res, next) => {
  try {
    const productId = String(req.params.id);
    const data = variantSchema.parse(req.body);
    const storeId = req.body.storeId
      ? resolveStoreId(req.user!, String(req.body.storeId))
      : undefined;

    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw new AppError(404, 'Product not found');

    const sku = data.sku ?? `${product.sku}-V${Date.now()}`;

    const variant = await prisma.$transaction(async (tx) => {
      const v = await tx.productVariant.create({
        data: {
          productId,
          sku,
          barcode: data.barcode || null,
          color: data.color || null,
          size: data.size || null,
          weight: data.weight || null,
          model: data.model || null,
          costPrice: data.costPrice != null ? new Prisma.Decimal(data.costPrice) : null,
          sellingPrice: data.sellingPrice != null ? new Prisma.Decimal(data.sellingPrice) : null,
          reorderLevel: data.reorderLevel,
        },
      });

      if (storeId && data.initialStock && data.initialStock > 0) {
        await tx.storeStock.create({
          data: { storeId, variantId: v.id, quantity: data.initialStock },
        });
      }

      return v;
    });

    res.status(201).json({ variant });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requirePermission('products.delete'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    await prisma.product.delete({ where: { id } });
    await createAuditLog({
      userId: req.user!.id,
      action: 'DELETE',
      entityType: 'Product',
      entityId: id,
      ipAddress: req.ip,
    });
    res.json({ message: 'Product deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
