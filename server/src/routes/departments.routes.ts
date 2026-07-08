import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { createAuditLog } from '../services/audit.service.js';

const router = Router();

router.use(requireAuth);

router.get('/', async (_req, res, next) => {
  try {
    const departments = await prisma.department.findMany({
      orderBy: { name: 'asc' },
      include: {
        subDepartments: { orderBy: { name: 'asc' } },
        _count: { select: { products: true } },
      },
    });
    res.json({ departments });
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('products.create'), async (req, res, next) => {
  try {
    const { name } = z.object({ name: z.string().min(1) }).parse(req.body);
    const department = await prisma.department.create({ data: { name } });
    await createAuditLog({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'Department',
      entityId: department.id,
      newValue: { name },
      ipAddress: req.ip,
    });
    res.status(201).json({ department });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requirePermission('products.edit'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { name } = z.object({ name: z.string().min(1) }).parse(req.body);
    const existing = await prisma.department.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'Department not found');
    const department = await prisma.department.update({ where: { id }, data: { name } });
    await createAuditLog({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'Department',
      entityId: id,
      previousValue: { name: existing.name },
      newValue: { name },
      ipAddress: req.ip,
    });
    res.json({ department });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requirePermission('products.delete'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const count = await prisma.product.count({ where: { departmentId: id } });
    if (count > 0) throw new AppError(400, 'Cannot delete department with products');
    await prisma.department.delete({ where: { id } });
    await createAuditLog({
      userId: req.user!.id,
      action: 'DELETE',
      entityType: 'Department',
      entityId: id,
      ipAddress: req.ip,
    });
    res.json({ message: 'Department deleted' });
  } catch (err) {
    next(err);
  }
});

router.post('/:departmentId/sub-departments', requirePermission('products.create'), async (req, res, next) => {
  try {
    const departmentId = String(req.params.departmentId);
    const { name } = z.object({ name: z.string().min(1) }).parse(req.body);
    const sub = await prisma.subDepartment.create({ data: { name, departmentId } });
    res.status(201).json({ subDepartment: sub });
  } catch (err) {
    next(err);
  }
});

router.patch('/sub-departments/:id', requirePermission('products.edit'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const { name } = z.object({ name: z.string().min(1) }).parse(req.body);
    const sub = await prisma.subDepartment.update({ where: { id }, data: { name } });
    res.json({ subDepartment: sub });
  } catch (err) {
    next(err);
  }
});

router.delete('/sub-departments/:id', requirePermission('products.delete'), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const count = await prisma.product.count({ where: { subDepartmentId: id } });
    if (count > 0) throw new AppError(400, 'Cannot delete sub-department with products');
    await prisma.subDepartment.delete({ where: { id } });
    res.json({ message: 'Sub-department deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
