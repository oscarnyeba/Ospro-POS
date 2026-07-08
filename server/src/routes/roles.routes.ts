import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { createAuditLog } from '../services/audit.service.js';

const router = Router();

const roleSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  permissionIds: z.array(z.string().cuid()).default([]),
});

router.use(requireAuth);

router.get('/', async (_req, res, next) => {
  try {
    const roles = await prisma.role.findMany({
      orderBy: { name: 'asc' },
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
    });

    res.json({
      roles: roles.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        userCount: r._count.users,
        permissions: r.permissions.map((rp) => ({
          id: rp.permission.id,
          code: rp.permission.code,
          name: rp.permission.name,
        })),
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/permissions', async (_req, res, next) => {
  try {
    const permissions = await prisma.permission.findMany({ orderBy: { name: 'asc' } });
    res.json({ permissions });
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('roles.manage'), async (req, res, next) => {
  try {
    const data = roleSchema.parse(req.body);

    const role = await prisma.role.create({
      data: {
        name: data.name,
        description: data.description,
        permissions: {
          create: data.permissionIds.map((permissionId) => ({ permissionId })),
        },
      },
      include: { permissions: { include: { permission: true } } },
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'Role',
      entityId: role.id,
      newValue: { name: role.name },
      ipAddress: req.ip,
    });

    res.status(201).json({ role });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requirePermission('roles.manage'), async (req, res, next) => {
  try {
    const data = roleSchema.partial().parse(req.body);
    const id = String(req.params.id);
    const existing = await prisma.role.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'Role not found');

    const role = await prisma.$transaction(async (tx) => {
      if (data.permissionIds) {
        await tx.rolePermission.deleteMany({ where: { roleId: existing.id } });
        if (data.permissionIds.length > 0) {
          await tx.rolePermission.createMany({
            data: data.permissionIds.map((permissionId) => ({
              roleId: existing.id,
              permissionId,
            })),
          });
        }
      }

      return tx.role.update({
        where: { id },
        data: { name: data.name, description: data.description },
        include: { permissions: { include: { permission: true } } },
      });
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'Role',
      entityId: role.id,
      previousValue: { name: existing.name },
      newValue: data,
      ipAddress: req.ip,
    });

    res.json({ role });
  } catch (err) {
    next(err);
  }
});

export default router;
