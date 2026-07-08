export type ReportParams = {
  period?: string;
  from?: string;
  to?: string;
  storeId?: string;
  type?: string;
  status?: string;
};

export async function downloadReport(
  reportType: string,
  format: 'pdf' | 'xlsx',
  params: ReportParams,
  token: string | null
) {
  const search = new URLSearchParams({ format, ...filterParams(params) });
  const res = await fetch(`/api/reports/export/${reportType}?${search}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Export failed');

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${reportType}-report.${format === 'pdf' ? 'pdf' : 'xlsx'}`;
  a.click();
  URL.revokeObjectURL(url);
}

function filterParams(params: ReportParams): Record<string, string> {
  const out: Record<string, string> = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v) out[k] = v;
  });
  return out;
}

export function buildReportQuery(params: ReportParams): string {
  const search = new URLSearchParams(filterParams(params));
  const q = search.toString();
  return q ? `?${q}` : '';
}
