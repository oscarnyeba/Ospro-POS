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

type ProfitReport = {
  period: string;
  revenue: number;
  cost: number;
  grossProfit: number;
  refunds: number;
  netProfit: number;
  marginPercent: number;
  byStore: { name: string; code: string; revenue: number; cost: number; profit: number }[];
  byProduct: { name: string; qty: number; revenue: number; profit: number; marginPercent: number }[];
};

export function ProfitReportPage() {
  const { token } = useAppSelector((s) => s.auth);
  const { currencySymbol } = useAppSelector((s) => s.settings.settings);
  const [params, setParams] = useState<ReportParams>({ period: 'monthly' });
  const [report, setReport] = useState<ProfitReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ report: ProfitReport }>(
        `/api/reports/profit${buildReportQuery(params)}`,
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
        onExport={(f) => downloadReport('profit', f, params, token)}
        loading={loading}
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {report && (
        <>
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard title="Revenue" value={formatAmount(report.revenue, currencySymbol)} />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard title="Gross Profit" value={formatAmount(report.grossProfit, currencySymbol)} color={colors.secondary} />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard title="Net Profit" value={formatAmount(report.netProfit, currencySymbol)} color={colors.primary} />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard title="Margin" value={`${report.marginPercent}%`} />
            </Grid>
          </Grid>
          <Typography variant="subtitle1" gutterBottom>
            Store Profitability
          </Typography>
          <ReportDataTable
            columns={[
              { id: 'name', label: 'Store' },
              { id: 'revenue', label: 'Revenue', align: 'right', format: (r) => formatAmount(r.revenue, currencySymbol) },
              { id: 'cost', label: 'Cost', align: 'right', format: (r) => formatAmount(r.cost, currencySymbol) },
              { id: 'profit', label: 'Profit', align: 'right', format: (r) => formatAmount(r.profit, currencySymbol) },
            ]}
            rows={report.byStore}
          />
          <Typography variant="subtitle1" sx={{ mt: 3 }} gutterBottom>
            Product Profitability
          </Typography>
          <ReportDataTable
            columns={[
              { id: 'name', label: 'Product' },
              { id: 'qty', label: 'Qty Sold', align: 'right' },
              { id: 'revenue', label: 'Revenue', align: 'right', format: (r) => formatAmount(r.revenue, currencySymbol) },
              { id: 'profit', label: 'Profit', align: 'right', format: (r) => formatAmount(r.profit, currencySymbol) },
              { id: 'marginPercent', label: 'Margin %', align: 'right', format: (r) => `${r.marginPercent}%` },
            ]}
            rows={report.byProduct}
          />
        </>
      )}
    </Box>
  );
}
