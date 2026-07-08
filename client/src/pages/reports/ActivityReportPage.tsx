import { useState } from 'react';
import { Alert, Box } from '@mui/material';
import { ReportFilters } from '@/components/ReportFilters';
import { ReportDataTable } from '@/components/ReportDataTable';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';
import { buildReportQuery, downloadReport, type ReportParams } from '@/utils/reportDownload';

type ActivityReport = {
  type: string;
  items: Record<string, unknown>[];
};

export function ActivityReportPage() {
  const { token } = useAppSelector((s) => s.auth);
  const [params, setParams] = useState<ReportParams>({ period: 'monthly', type: 'cashier' });
  const [report, setReport] = useState<ActivityReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ report: ActivityReport }>(
        `/api/reports/activity${buildReportQuery(params)}`,
        { token }
      );
      setReport(res.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report');
    } finally {
      setLoading(false);
    }
  };

  const columns = () => {
    const t = params.type ?? 'cashier';
    if (t === 'voids')
      return [
        { id: 'receiptNumber', label: 'Receipt' },
        { id: 'amount', label: 'Amount', align: 'right' as const, format: (r: Record<string, unknown>) => `$${Number(r.amount).toFixed(2)}` },
        { id: 'cashier', label: 'Cashier' },
        { id: 'voidedBy', label: 'Voided By' },
        { id: 'voidedAt', label: 'Date', format: (r: Record<string, unknown>) => r.voidedAt ? new Date(String(r.voidedAt)).toLocaleString() : '—' },
      ];
    if (t === 'audit')
      return [
        { id: 'action', label: 'Action' },
        { id: 'entityType', label: 'Entity' },
        { id: 'user', label: 'User' },
        { id: 'createdAt', label: 'Date', format: (r: Record<string, unknown>) => new Date(String(r.createdAt)).toLocaleString() },
      ];
    return [
      { id: 'name', label: 'Cashier' },
      { id: 'total', label: 'Sales', align: 'right' as const, format: (r: Record<string, unknown>) => `$${Number(r.total).toFixed(2)}` },
      { id: 'count', label: 'Transactions', align: 'right' as const },
    ];
  };

  return (
    <Box>
      <ReportFilters
        params={params}
        onChange={setParams}
        onRun={run}
        onExport={(f) => downloadReport('activity', f, params, token)}
        showActivityType
        loading={loading}
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {report && <ReportDataTable columns={columns()} rows={report.items} />}
    </Box>
  );
}
