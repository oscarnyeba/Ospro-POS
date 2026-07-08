import { useState } from 'react';
import { Alert, Box, Grid, Typography } from '@mui/material';
import { ReportFilters } from '@/components/ReportFilters';
import { ReportDataTable } from '@/components/ReportDataTable';
import { StatCard } from '@/components/StatCard';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';
import { buildReportQuery, downloadReport, type ReportParams } from '@/utils/reportDownload';
import { colors } from '@/theme';
import { formatAmount } from '@/utils/currency';

type SalesReport = {
  period: string;
  totalSales: number;
  transactionCount: number;
  averageTicket: number;
  byStore: { name: string; code: string; total: number; count: number }[];
  byCashier: { name: string; total: number; count: number }[];
};

export function SalesReportPage() {
  const { token } = useAppSelector((s) => s.auth);
  const { currencySymbol } = useAppSelector((s) => s.settings.settings);
  const [params, setParams] = useState<ReportParams>({ period: 'monthly' });
  const [report, setReport] = useState<SalesReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ report: SalesReport }>(
        `/api/reports/sales${buildReportQuery(params)}`,
        { token }
      );
      setReport(res.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report');
    } finally {
      setLoading(false);
    }
  };

  const exportReport = (format: 'pdf' | 'xlsx') =>
    downloadReport('sales', format, params, token).catch(() =>
      setError('Export failed')
    );

  return (
    <Box>
      <ReportFilters
        params={params}
        onChange={setParams}
        onRun={run}
        onExport={exportReport}
        loading={loading}
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {report && (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {report.period}
          </Typography>
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <StatCard title="Total Sales" value={formatAmount(report.totalSales, currencySymbol)} color={colors.secondary} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <StatCard title="Transactions" value={report.transactionCount} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <StatCard title="Avg. Ticket" value={formatAmount(report.averageTicket, currencySymbol)} />
            </Grid>
          </Grid>
          <Typography variant="subtitle1" gutterBottom>
            Sales by Store
          </Typography>
          <ReportDataTable
            columns={[
              { id: 'name', label: 'Store' },
              { id: 'code', label: 'Code' },
              { id: 'total', label: 'Total', align: 'right', format: (r) => formatAmount(r.total, currencySymbol) },
              { id: 'count', label: 'Transactions', align: 'right' },
            ]}
            rows={report.byStore}
          />
          <Typography variant="subtitle1" sx={{ mt: 3 }} gutterBottom>
            Sales by Cashier
          </Typography>
          <ReportDataTable
            columns={[
              { id: 'name', label: 'Cashier' },
              { id: 'total', label: 'Total', align: 'right', format: (r) => formatAmount(r.total, currencySymbol) },
              { id: 'count', label: 'Transactions', align: 'right' },
            ]}
            rows={report.byCashier}
          />
        </>
      )}
    </Box>
  );
}
