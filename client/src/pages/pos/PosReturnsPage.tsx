import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';
import { StoreSelect } from '@/components/StoreSelect';
import { formatAmount } from '@/utils/currency';

type Sale = {
  id: string;
  receiptNumber: string;
  status: string;
  lines: {
    id: string;
    productName: string;
    variantLabel: string;
    quantity: number;
    returnedQty: number;
    lineTotal: number | string;
  }[];
};

type ReturnRecord = {
  id: string;
  returnNumber: string;
  type: string;
  totalRefund: number | string;
  createdAt: string;
  sale: { receiptNumber: string };
  processedBy: { fullName: string };
};

export function PosReturnsPage() {
  const { token } = useAppSelector((s) => s.auth);
  const { currencySymbol } = useAppSelector((s) => s.settings.settings);
  const [storeId, setStoreId] = useState('');
  const [receiptQuery, setReceiptQuery] = useState('');
  const [sale, setSale] = useState<Sale | null>(null);
  const [returnQty, setReturnQty] = useState<Record<string, number>>({});
  const [returnType, setReturnType] = useState<'REFUND' | 'EXCHANGE'>('REFUND');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [history, setHistory] = useState<ReturnRecord[]>([]);
  const [successOpen, setSuccessOpen] = useState(false);

  const loadHistory = () => {
    const params = storeId ? `?storeId=${storeId}` : '';
    apiRequest<{ returns: ReturnRecord[] }>(`/api/pos/returns${params}`, { token }).then((r) =>
      setHistory(r.returns)
    );
  };

  useEffect(() => {
    loadHistory();
  }, [token, storeId]);

  const findSale = async () => {
    setError('');
    setSale(null);
    const res = await apiRequest<{ sales: Sale[] }>(
      `/api/pos/sales?limit=100${storeId ? `&storeId=${storeId}` : ''}`,
      { token }
    );
    const found = res.sales.find(
      (s) =>
        s.receiptNumber.toLowerCase() === receiptQuery.trim().toLowerCase() &&
        s.status === 'COMPLETED'
    );
    if (!found) {
      setError('Sale not found or already voided');
      return;
    }
    const detail = await apiRequest<{ sale: Sale }>(`/api/pos/sales/${found.id}`, { token });
    setSale(detail.sale);
    const qty: Record<string, number> = {};
    detail.sale.lines.forEach((l) => {
      qty[l.id] = 0;
    });
    setReturnQty(qty);
  };

  const submitReturn = async () => {
    if (!sale) return;
    const lines = Object.entries(returnQty)
      .filter(([, q]) => q > 0)
      .map(([saleLineId, quantity]) => ({ saleLineId, quantity }));

    if (lines.length === 0) {
      setError('Select at least one item to return');
      return;
    }

    await apiRequest('/api/pos/returns', {
      method: 'POST',
      token,
      body: JSON.stringify({ saleId: sale.id, type: returnType, reason, lines }),
    });

    setSale(null);
    setReceiptQuery('');
    setSuccessOpen(true);
    loadHistory();
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <Box sx={{ minWidth: 200 }}>
          <StoreSelect value={storeId} onChange={setStoreId} />
        </Box>
        <TextField
          size="small"
          label="Receipt number"
          value={receiptQuery}
          onChange={(e) => setReceiptQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && findSale()}
        />
        <Button variant="contained" onClick={findSale}>
          Load Sale
        </Button>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {sale && (
        <Box sx={{ mb: 3, p: 2, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
          <Typography variant="h6" gutterBottom>
            Return for {sale.receiptNumber}
          </Typography>
          <FormControl size="small" sx={{ minWidth: 160, mb: 2 }}>
            <InputLabel>Type</InputLabel>
            <Select
              value={returnType}
              label="Type"
              onChange={(e) => setReturnType(e.target.value as 'REFUND' | 'EXCHANGE')}
            >
              <MenuItem value="REFUND">Refund</MenuItem>
              <MenuItem value="EXCHANGE">Exchange</MenuItem>
            </Select>
          </FormControl>
          <TextField
            fullWidth
            size="small"
            label="Reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            sx={{ mb: 2 }}
          />
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Product</TableCell>
                <TableCell align="right">Sold</TableCell>
                <TableCell align="right">Returned</TableCell>
                <TableCell align="right">Return Qty</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {sale.lines.map((l) => {
                const max = l.quantity - l.returnedQty;
                return (
                  <TableRow key={l.id}>
                    <TableCell>
                      {l.productName} ({l.variantLabel})
                    </TableCell>
                    <TableCell align="right">{l.quantity}</TableCell>
                    <TableCell align="right">{l.returnedQty}</TableCell>
                    <TableCell align="right">
                      <TextField
                        type="number"
                        size="small"
                        sx={{ width: 70 }}
                        inputProps={{ min: 0, max }}
                        value={returnQty[l.id] ?? 0}
                        disabled={max === 0}
                        onChange={(e) =>
                          setReturnQty({
                            ...returnQty,
                            [l.id]: Math.min(max, Number(e.target.value)),
                          })
                        }
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <Button variant="contained" sx={{ mt: 2 }} onClick={submitReturn}>
            Process Return
          </Button>
        </Box>
      )}

      <Typography variant="h6" gutterBottom>
        Return History
      </Typography>
      <Table sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
        <TableHead>
          <TableRow>
            <TableCell>Return #</TableCell>
            <TableCell>Receipt</TableCell>
            <TableCell>Type</TableCell>
            <TableCell>Refund</TableCell>
            <TableCell>By</TableCell>
            <TableCell>Date</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {history.map((r) => (
            <TableRow key={r.id} hover>
              <TableCell>{r.returnNumber}</TableCell>
              <TableCell>{r.sale.receiptNumber}</TableCell>
              <TableCell>{r.type}</TableCell>
              <TableCell>{formatAmount(r.totalRefund, currencySymbol)}</TableCell>
              <TableCell>{r.processedBy.fullName}</TableCell>
              <TableCell>{new Date(r.createdAt).toLocaleString()}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={successOpen} onClose={() => setSuccessOpen(false)}>
        <DialogTitle>Return Processed</DialogTitle>
        <DialogContent>Stock has been restored.</DialogContent>
        <DialogActions>
          <Button onClick={() => setSuccessOpen(false)}>OK</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
