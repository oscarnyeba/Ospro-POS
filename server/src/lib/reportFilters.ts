import { z } from 'zod';

export const reportQuerySchema = z.object({
  period: z
    .enum(['daily', 'weekly', 'monthly', 'yearly', 'custom'])
    .default('monthly'),
  from: z.string().optional(),
  to: z.string().optional(),
  storeId: z.string().cuid().optional(),
});

export type ReportQuery = z.infer<typeof reportQuerySchema>;

export type DateRange = { start: Date; end: Date; label: string };

export function resolveDateRange(query: ReportQuery): DateRange {
  const now = new Date();
  const end = query.to ? endOfDay(new Date(query.to)) : endOfDay(now);

  switch (query.period) {
    case 'daily': {
      const start = startOfDay(now);
      return { start, end: endOfDay(now), label: 'Today' };
    }
    case 'weekly': {
      const start = new Date(now);
      start.setDate(start.getDate() - 7);
      start.setHours(0, 0, 0, 0);
      return { start, end, label: 'Last 7 days' };
    }
    case 'monthly': {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { start, end, label: 'This month' };
    }
    case 'yearly': {
      const start = new Date(now.getFullYear(), 0, 1);
      return { start, end, label: 'This year' };
    }
    case 'custom': {
      if (!query.from) throw new Error('from date is required for custom period');
      const start = startOfDay(new Date(query.from));
      return {
        start,
        end,
        label: `${start.toLocaleDateString()} – ${end.toLocaleDateString()}`,
      };
    }
  }
}

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}
