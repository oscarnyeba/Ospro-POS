import { useState } from 'react';
import { Alert, Box, Typography } from '@mui/material';
import { ReportFilters } from '@/components/ReportFilters';
import { ReportDataTable } from '@/components/ReportDataTable';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';
import { buildReportQuery, downloadReport, type ReportParams } from '@/utils/reportDownload';

type SuppliersReport = {
  period: string;
  suppliers: Record<string, unknown>[];
  recentOrders: Record<string, unknown>[];
};

export function SuppliersReportPage() {
  const { token } = useAppSelector((s) => s.auth);
  const [params, setParams] = useState<ReportParams>({ period: 'monthly' });
  const [report, setReport] = useState<SuppliersReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ report: SuppliersReport }>(
        `/api/reports/suppliers${buildReportQuery(params)}`,
        { token }
      );
      setReport(res.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box>
      <ReportFilters
        params={params}
        onChange={setParams}
        onRun={run}
        onExport={(f) => downloadReport('suppliers', f, params, token)}
        loading={loading}
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {report && (
        <>
          <Typography variant="subtitle1" gutterBottom>
            Supplier Performance — {report.period}
          </Typography>
          <ReportDataTable
            columns={[
              { id: 'name', label: 'Supplier' },
              { id: 'orderCount', label: 'Orders', align: 'right' },
              { id: 'totalSpent', label: 'Received', align: 'right', format: (r) => `$${Number(r.totalSpent).toFixed(2)}` },
              { id: 'outstanding', label: 'Outstanding POs', align: 'right', format: (r) => `$${Number(r.outstanding).toFixed(2)}` },
            ]}
            rows={report.suppliers}
          />
          <Typography variant="subtitle1" sx={{ mt: 3 }} gutterBottom>
            Recent Purchase Orders
          </Typography>
          <ReportDataTable
            columns={[
              { id: 'orderNumber', label: 'PO #' },
              { id: 'supplier', label: 'Supplier' },
              { id: 'store', label: 'Store' },
              { id: 'status', label: 'Status' },
              { id: 'total', label: 'Total', align: 'right', format: (r) => `$${Number(r.total).toFixed(2)}` },
            ]}
            rows={report.recentOrders}
          />
        </>
      )}
    </Box>
  );
}
