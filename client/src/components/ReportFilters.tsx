import {
  Box,
  Button,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  TextField,
} from '@mui/material';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import TableViewIcon from '@mui/icons-material/TableView';
import { StoreSelect } from '@/components/StoreSelect';
import type { ReportParams } from '@/utils/reportDownload';

type Props = {
  params: ReportParams;
  onChange: (params: ReportParams) => void;
  onRun: () => void;
  onExport?: (format: 'pdf' | 'xlsx') => void;
  showInventoryType?: boolean;
  showActivityType?: boolean;
  showTransferStatus?: boolean;
  loading?: boolean;
};

const PERIODS = [
  { value: 'daily', label: 'Today' },
  { value: 'weekly', label: 'Last 7 days' },
  { value: 'monthly', label: 'This month' },
  { value: 'yearly', label: 'This year' },
  { value: 'custom', label: 'Custom range' },
];

export function ReportFilters({
  params,
  onChange,
  onRun,
  onExport,
  showInventoryType,
  showActivityType,
  showTransferStatus,
  loading,
}: Props) {
  const set = (patch: Partial<ReportParams>) => onChange({ ...params, ...patch });

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 3, alignItems: 'flex-start' }}>
      <Box sx={{ minWidth: 200 }}>
        <StoreSelect
          value={params.storeId ?? ''}
          onChange={(storeId) => set({ storeId })}
          label="Store (optional)"
        />
      </Box>

      {!showTransferStatus && (
        <FormControl size="small" sx={{ minWidth: 160 }}>
          <InputLabel>Period</InputLabel>
          <Select
            value={params.period ?? 'monthly'}
            label="Period"
            onChange={(e) => set({ period: e.target.value })}
          >
            {PERIODS.map((p) => (
              <MenuItem key={p.value} value={p.value}>
                {p.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      )}

      {params.period === 'custom' && (
        <>
          <TextField
            size="small"
            type="date"
            label="From"
            InputLabelProps={{ shrink: true }}
            value={params.from ?? ''}
            onChange={(e) => set({ from: e.target.value })}
          />
          <TextField
            size="small"
            type="date"
            label="To"
            InputLabelProps={{ shrink: true }}
            value={params.to ?? ''}
            onChange={(e) => set({ to: e.target.value })}
          />
        </>
      )}

      {showInventoryType && (
        <FormControl size="small" sx={{ minWidth: 160 }}>
          <InputLabel>Report</InputLabel>
          <Select
            value={params.type ?? 'current'}
            label="Report"
            onChange={(e) => set({ type: e.target.value })}
          >
            <MenuItem value="current">Current Stock</MenuItem>
            <MenuItem value="low">Low Stock</MenuItem>
            <MenuItem value="out">Out of Stock</MenuItem>
            <MenuItem value="fast">Fast Moving</MenuItem>
            <MenuItem value="slow">Slow Moving</MenuItem>
            <MenuItem value="dead">Dead Stock</MenuItem>
          </Select>
        </FormControl>
      )}

      {showActivityType && (
        <FormControl size="small" sx={{ minWidth: 160 }}>
          <InputLabel>Activity</InputLabel>
          <Select
            value={params.type ?? 'cashier'}
            label="Activity"
            onChange={(e) => set({ type: e.target.value })}
          >
            <MenuItem value="cashier">Sales by Cashier</MenuItem>
            <MenuItem value="voids">Voided Transactions</MenuItem>
            <MenuItem value="audit">User Actions</MenuItem>
          </Select>
        </FormControl>
      )}

      {showTransferStatus && (
        <FormControl size="small" sx={{ minWidth: 140 }}>
          <InputLabel>Status</InputLabel>
          <Select
            value={params.status ?? ''}
            label="Status"
            onChange={(e) => set({ status: e.target.value })}
          >
            <MenuItem value="">All</MenuItem>
            <MenuItem value="PENDING">Pending</MenuItem>
            <MenuItem value="APPROVED">Approved</MenuItem>
            <MenuItem value="DISPATCHED">Dispatched</MenuItem>
            <MenuItem value="RECEIVED">Completed</MenuItem>
          </Select>
        </FormControl>
      )}

      <Button variant="contained" onClick={onRun} disabled={loading}>
        {loading ? 'Loading…' : 'Run Report'}
      </Button>

      {onExport && (
        <>
          <Button
            variant="outlined"
            startIcon={<PictureAsPdfIcon />}
            onClick={() => onExport('pdf')}
          >
            PDF
          </Button>
          <Button
            variant="outlined"
            startIcon={<TableViewIcon />}
            onClick={() => onExport('xlsx')}
          >
            Excel
          </Button>
        </>
      )}
    </Box>
  );
}
