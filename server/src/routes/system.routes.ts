import { Router } from 'express';
import { z } from 'zod';
import path from 'path';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import {
  listBackups,
  createDatabaseBackup,
  restoreDatabaseBackup,
  deleteBackup,
  getBackupDirectory,
} from '../services/backup.service.js';
import { createAuditLog } from '../services/audit.service.js';

import { getSettings, updateSettings } from '../services/settings.service.js';

const router = Router();

router.get('/settings', async (_req, res, next) => {
  try {
    const settings = getSettings();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

router.use(requireAuth);

router.get('/info', requirePermission('stores.manage'), async (_req, res) => {
  res.json({
    version: '2.1.0',
    backupDir: getBackupDirectory(),
    autoBackupEnabled: process.env.ENABLE_AUTO_BACKUP === 'true',
    platform: process.platform,
  });
});

router.patch('/settings', requirePermission('stores.manage'), async (req, res, next) => {
  try {
    const data = z.object({
      appName: z.string().min(1).optional(),
      currencyCode: z.string().min(1).optional(),
      currencySymbol: z.string().min(1).optional(),
    }).parse(req.body);

    const prevSettings = getSettings();
    const settings = updateSettings(data);

    await createAuditLog({
      userId: req.user!.id,
      action: 'UPDATE',
      entityType: 'SystemSettings',
      previousValue: { ...prevSettings },
      newValue: { ...settings },
      ipAddress: req.ip,
    });

    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

router.get('/backups', requirePermission('stores.manage'), async (_req, res, next) => {
  try {
    const backups = await listBackups();
    res.json({ backups });
  } catch (err) {
    next(err);
  }
});

router.post('/backups', requirePermission('stores.manage'), async (req, res, next) => {
  try {
    const result = await createDatabaseBackup();
    await createAuditLog({
      userId: req.user!.id,
      action: 'BACKUP',
      entityType: 'System',
      newValue: { filename: result.filename },
      ipAddress: req.ip,
    });
    res.status(201).json({ backup: result });
  } catch (err) {
    next(err);
  }
});

router.post('/backups/restore', requirePermission('stores.manage'), async (req, res, next) => {
  try {
    const { filename } = z.object({ filename: z.string().min(1) }).parse(req.body);
    await restoreDatabaseBackup(filename);
    await createAuditLog({
      userId: req.user!.id,
      action: 'RESTORE',
      entityType: 'System',
      newValue: { filename },
      ipAddress: req.ip,
    });
    res.json({ message: 'Database restored successfully. Restart the application.' });
  } catch (err) {
    next(err);
  }
});

router.delete('/backups/:filename', requirePermission('stores.manage'), async (req, res, next) => {
  try {
    const filename = path.basename(String(req.params.filename));
    await deleteBackup(filename);
    res.json({ message: 'Backup deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
