import { useState } from 'react';
import { Alert, Box } from '@mui/material';
import { ReportFilters } from '@/components/ReportFilters';
import { ReportDataTable } from '@/components/ReportDataTable';
import { StatCard } from '@/components/StatCard';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';
import { buildReportQuery, downloadReport, type ReportParams } from '@/utils/reportDownload';

type TransfersReport = {
  total: number;
  pendingCount: number;
  completedCount: number;
  transfers: Record<string, unknown>[];
};

export function TransfersReportPage() {
  const { token } = useAppSelector((s) => s.auth);
  const [params, setParams] = useState<ReportParams>({});
  const [report, setReport] = useState<TransfersReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ report: TransfersReport }>(
        `/api/reports/transfers${buildReportQuery(params)}`,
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
        onExport={(f) => downloadReport('transfers', f, params, token)}
        showTransferStatus
        loading={loading}
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {report && (
        <>
          <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
            <StatCard title="Total" value={report.total} />
            <StatCard title="Pending" value={report.pendingCount} />
            <StatCard title="Completed" value={report.completedCount} />
          </Box>
          <ReportDataTable
            columns={[
              { id: 'transferNumber', label: 'Transfer #' },
              { id: 'from', label: 'From' },
              { id: 'to', label: 'To' },
              { id: 'status', label: 'Status' },
              { id: 'requestedBy', label: 'Requested By' },
              {
                id: 'createdAt',
                label: 'Date',
                format: (r) => new Date(String(r.createdAt)).toLocaleDateString(),
              },
            ]}
            rows={report.transfers}
          />
        </>
      )}
    </Box>
  );
}
