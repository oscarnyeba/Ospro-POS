import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { canAccessAllStores, assertStoreAccess } from '../lib/storeAccess.js';
import { reportQuerySchema, resolveDateRange } from '../lib/reportFilters.js';
import type { AuthUser } from '../middleware/auth.js';
import type { StoreScope } from '../services/reports.service.js';
import {
  getSalesReport,
  getProfitReport,
  getInventoryReport,
  getTransfersReport,
  getSuppliersReport,
  getActivityReport,
} from '../services/reports.service.js';
import {
  exportReportPdf,
  exportReportExcel,
  flattenReportForExport,
} from '../services/report-export.service.js';
import { AppError } from '../lib/errors.js';

const router = Router();

router.use(requireAuth, requirePermission('reports.view'));

function buildScope(user: AuthUser, storeId?: string): StoreScope {
  if (storeId) {
    assertStoreAccess(user, storeId);
    return { storeId };
  }
  if (canAccessAllStores(user)) return {};
  return { storeIds: user.storeIds };
}

router.get('/sales', async (req, res, next) => {
  try {
    const query = reportQuerySchema.parse(req.query);
    const range = resolveDateRange(query);
    const scope = buildScope(req.user!, query.storeId);
    const data = await getSalesReport(scope, range);
    res.json({ report: data });
  } catch (err) {
    next(err);
  }
});

router.get('/profit', async (req, res, next) => {
  try {
    const query = reportQuerySchema.parse(req.query);
    const range = resolveDateRange(query);
    const scope = buildScope(req.user!, query.storeId);
    const data = await getProfitReport(scope, range);
    res.json({ report: data });
  } catch (err) {
    next(err);
  }
});

router.get('/inventory', async (req, res, next) => {
  try {
    const query = reportQuerySchema.extend({
      type: z
        .enum(['current', 'low', 'out', 'fast', 'slow', 'dead'])
        .default('current'),
    }).parse(req.query);
    const range =
      ['fast', 'slow', 'dead'].includes(query.type)
        ? resolveDateRange(query)
        : undefined;
    const scope = buildScope(req.user!, query.storeId);
    const data = await getInventoryReport(scope, query.type, range);
    res.json({ report: data });
  } catch (err) {
    next(err);
  }
});

router.get('/transfers', async (req, res, next) => {
  try {
    const { storeId, status } = z
      .object({
        storeId: z.string().cuid().optional(),
        status: z.string().optional(),
      })
      .parse(req.query);
    const scope = buildScope(req.user!, storeId);
    const data = await getTransfersReport(scope, status);
    res.json({ report: data });
  } catch (err) {
    next(err);
  }
});

router.get('/suppliers', async (req, res, next) => {
  try {
    const query = reportQuerySchema.extend({
      supplierId: z.string().cuid().optional(),
    }).parse(req.query);
    const range = resolveDateRange(query);
    const scope = buildScope(req.user!, query.storeId);
    const data = await getSuppliersReport(scope, range, query.supplierId);
    res.json({ report: data });
  } catch (err) {
    next(err);
  }
});

router.get('/activity', async (req, res, next) => {
  try {
    const query = reportQuerySchema.extend({
      type: z.enum(['cashier', 'voids', 'audit']).default('cashier'),
    }).parse(req.query);
    const range = resolveDateRange(query);
    const scope = buildScope(req.user!, query.storeId);
    const data = await getActivityReport(scope, range, query.type);
    res.json({ report: data });
  } catch (err) {
    next(err);
  }
});

router.get('/export/:reportType', async (req, res, next) => {
  try {
    const reportType = String(req.params.reportType);
    const format = z.enum(['pdf', 'xlsx']).parse(req.query.format ?? 'pdf');
    const query = reportQuerySchema.parse(req.query);

    const validTypes = ['sales', 'profit', 'inventory', 'transfers', 'suppliers', 'activity'];
    if (!validTypes.includes(reportType)) {
      throw new AppError(400, 'Invalid report type');
    }

    const range = resolveDateRange(query);
    const scope = buildScope(req.user!, query.storeId);

    let data: Record<string, unknown>;
    switch (reportType) {
      case 'sales':
        data = (await getSalesReport(scope, range)) as Record<string, unknown>;
        break;
      case 'profit':
        data = (await getProfitReport(scope, range)) as Record<string, unknown>;
        break;
      case 'inventory': {
        const invType = z
          .enum(['current', 'low', 'out', 'fast', 'slow', 'dead'])
          .parse(req.query.type ?? 'current');
        const invRange = ['fast', 'slow', 'dead'].includes(invType) ? range : undefined;
        data = (await getInventoryReport(scope, invType, invRange)) as Record<string, unknown>;
        break;
      }
      case 'transfers':
        data = (await getTransfersReport(
          scope,
          req.query.status as string | undefined
        )) as Record<string, unknown>;
        break;
      case 'suppliers':
        data = (await getSuppliersReport(
          scope,
          range,
          req.query.supplierId as string | undefined
        )) as Record<string, unknown>;
        break;
      case 'activity':
        data = (await getActivityReport(
          scope,
          range,
          String(req.query.type ?? 'cashier')
        )) as Record<string, unknown>;
        break;
      default:
        data = {};
    }

    const exportOpts = flattenReportForExport(reportType, data);
    const filename = `${reportType}-report-${Date.now()}`;

    if (format === 'pdf') {
      const buffer = await exportReportPdf(exportOpts);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.pdf"`);
      res.send(buffer);
    } else {
      const buffer = await exportReportExcel(exportOpts);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.xlsx"`);
      res.send(buffer);
    }
  } catch (err) {
    next(err);
  }
});

export default router;
