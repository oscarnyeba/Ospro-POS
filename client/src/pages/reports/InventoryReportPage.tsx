import { useState } from 'react';
import { Alert, Box, Typography } from '@mui/material';
import { ReportFilters } from '@/components/ReportFilters';
import { ReportDataTable } from '@/components/ReportDataTable';
import { StatCard } from '@/components/StatCard';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';
import { buildReportQuery, downloadReport, type ReportParams } from '@/utils/reportDownload';

type InventoryReport = {
  type: string;
  totalValue?: number;
  itemCount?: number;
  items: Record<string, unknown>[];
};

export function InventoryReportPage() {
  const { token } = useAppSelector((s) => s.auth);
  const [params, setParams] = useState<ReportParams>({ period: 'monthly', type: 'current' });
  const [report, setReport] = useState<InventoryReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ report: InventoryReport }>(
        `/api/reports/inventory${buildReportQuery(params)}`,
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
    const t = params.type ?? 'current';
    if (t === 'low')
      return [
        { id: 'productName', label: 'Product' },
        { id: 'sku', label: 'SKU' },
        { id: 'quantity', label: 'Qty', align: 'right' as const },
        { id: 'reorderLevel', label: 'Reorder', align: 'right' as const },
        { id: 'status', label: 'Status' },
      ];
    if (t === 'fast' || t === 'slow')
      return [
        { id: 'productName', label: 'Product' },
        { id: 'sku', label: 'SKU' },
        { id: 'storeCode', label: 'Store' },
        { id: 'quantitySold', label: 'Sold', align: 'right' as const },
        { id: 'stockOnHand', label: 'Stock', align: 'right' as const },
      ];
    if (t === 'dead')
      return [
        { id: 'productName', label: 'Product' },
        { id: 'sku', label: 'SKU' },
        { id: 'stockOnHand', label: 'Stock', align: 'right' as const },
        { id: 'tiedUpValue', label: 'Value', align: 'right' as const, format: (r: Record<string, unknown>) => `$${Number(r.tiedUpValue).toFixed(2)}` },
      ];
    return [
      { id: 'productName', label: 'Product' },
      { id: 'sku', label: 'SKU' },
      { id: 'storeCode', label: 'Store' },
      { id: 'quantity', label: 'Qty', align: 'right' as const },
      { id: 'value', label: 'Value', align: 'right' as const, format: (r: Record<string, unknown>) => `$${Number(r.value).toFixed(2)}` },
    ];
  };

  return (
    <Box>
      <ReportFilters
        params={params}
        onChange={setParams}
        onRun={run}
        onExport={(f) => downloadReport('inventory', f, params, token)}
        showInventoryType
        loading={loading}
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {report && (
        <>
          {report.totalValue != null && (
            <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
              <StatCard title="Stock Value" value={`$${report.totalValue.toLocaleString()}`} />
              <StatCard title="SKU Count" value={report.itemCount ?? report.items.length} />
            </Box>
          )}
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {report.items.length} item(s)
          </Typography>
          <ReportDataTable columns={columns()} rows={report.items} />
        </>
      )}
    </Box>
  );
}
