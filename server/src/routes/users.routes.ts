import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { createAuditLog } from '../services/audit.service.js';

const router = Router();

const createUserSchema = z.object({
  fullName: z.string().min(1),
  username: z.string().min(3),
  email: z.string().email(),
  phoneNumber: z.string().optional(),
  password: z.string().min(8),
  roleId: z.string().cuid(),
  storeIds: z.array(z.string().cuid()).default([]),
  isActive: z.boolean().default(true),
});

const updateUserSchema = z.object({
  fullName: z.string().min(1).optional(),
  username: z.string().min(3).optional(),
  email: z.string().email().optional(),
  phoneNumber: z.string().optional(),
  password: z.string().min(8).optional(),
  roleId: z.string().cuid().optional(),
  storeIds: z.array(z.string().cuid()).optional(),
  isActive: z.boolean().optional(),
});

router.use(requireAuth, requirePermission('users.manage'));

router.get('/', async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: { fullName: 'asc' },
      include: {
        role: true,
        stores: { include: { store: true } },
      },
    });
    res.json({
      users: users.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        username: u.username,
        email: u.email,
        phoneNumber: u.phoneNumber,
        isActive: u.isActive,
        role: { id: u.role.id, name: u.role.name },
        stores: u.stores.map((s) => ({ id: s.store.id, name: s.store.name, code: s.store.code })),
        createdAt: u.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const data = createUserSchema.parse(req.body);

    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { username: { equals: data.username, mode: 'insensitive' } },
          { email: { equals: data.email, mode: 'insensitive' } },
        ],
      },
    });
    if (existing) throw new AppError(409, 'Username or email already exists');

    const passwordHash = await bcrypt.hash(data.password, 12);

    const user = await prisma.user.create({
      data: {
        fullName: data.fullName,
        username: data.username,
        email: data.email,
        phoneNumber: data.phoneNumber,
        passwordHash,
        roleId: data.roleId,
        isActive: data.isActive,
        stores: {
          create: data.storeIds.map((storeId) => ({ storeId })),
        },
      },
      include: { role: true, stores: { include: { store: true } } },
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'CREATE',
      entityType: 'User',
      entityId: user.id,
      newValue: { fullName: user.fullName, username: user.username, email: user.email },
      ipAddress: req.ip,
    });

    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const data = updateUserSchema.parse(req.body);
    const id = String(req.params.id);
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, 'User not found');

    if (data.username || data.email) {
      const conflict = await prisma.user.findFirst({
        where: {
          id: { not: existing.id },
          OR: [
            data.username
              ? { username: { equals: data.username, mode: 'insensitive' } }
              : undefined,
            data.email ? { email: { equals: data.email, mode: 'insensitive' } } : undefined,
          ].filter(Boolean) as object[],
        },
      });
      if (conflict) throw new AppError(409, 'Username or email already exists');
    }

    const updateData: Record<string, unknown> = {
      fullName: data.fullName,
      username: data.username,
      email: data.email,
      phoneNumber: data.phoneNumber,
      roleId: data.roleId,
      isActive: data.isActive,
    };

    if (data.password) {
      updateData.passwordHash = await bcrypt.hash(data.password, 12);
    }

    const user = await prisma.$transaction(async (tx) => {
      if (data.storeIds) {
        await tx.userStore.deleteMany({ where: { userId: existing.id } });
        if (data.storeIds.length > 0) {
          await tx.userStore.createMany({
            data: data.storeIds.map((storeId) => ({ userId: existing.id, storeId })),
          });
        }
      }

      return tx.user.update({
        where: { id: existing.id },
        data: updateData,
        include: { role: true, stores: { include: { store: true } } },
      });
    });

    await createAuditLog({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'User',
      entityId: user.id,
      previousValue: {
        fullName: existing.fullName,
        isActive: existing.isActive,
        roleId: existing.roleId,
      },
      newValue: data,
      ipAddress: req.ip,
    });

    res.json({ user });
  } catch (err) {
    next(err);
  }
});

export default router;
