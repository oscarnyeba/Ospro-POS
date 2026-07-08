import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
} from '@mui/material';
import { useAppSelector } from '@/hooks/redux';
import { hasPermission } from '@/store/authSlice';
import { apiRequest } from '@/api/client';
import { StoreSelect } from '@/components/StoreSelect';
import { ReceiptView, type ReceiptData } from '@/components/ReceiptView';
import { formatAmount } from '@/utils/currency';

type Sale = ReceiptData & {
  status: string;
  id: string;
};

export function PosSalesPage() {
  const { token, user } = useAppSelector((s) => s.auth);
  const { currencySymbol } = useAppSelector((s) => s.settings.settings);
  const canVoid = hasPermission(user, 'sales.void');
  const [storeId, setStoreId] = useState('');
  const [receiptSearch, setReceiptSearch] = useState('');
  const [sales, setSales] = useState<Sale[]>([]);
  const [viewSale, setViewSale] = useState<Sale | null>(null);

  const load = () => {
    if (!token) return;
    const params = storeId ? `?storeId=${storeId}&limit=50` : '?limit=50';
    apiRequest<{ sales: Sale[] }>(`/api/pos/sales${params}`, { token }).then((r) =>
      setSales(r.sales)
    );
  };

  useEffect(() => {
    load();
  }, [token, storeId]);

  const searchReceipt = async () => {
    if (!receiptSearch.trim()) return load();
    const match = sales.find((s) =>
      s.receiptNumber.toLowerCase().includes(receiptSearch.toLowerCase())
    );
    if (match) {
      setViewSale(match);
      return;
    }
    const res = await apiRequest<{ sales: Sale[] }>(
      `/api/pos/sales?limit=100${storeId ? `&storeId=${storeId}` : ''}`,
      { token }
    );
    const found = res.sales.find((s) =>
      s.receiptNumber.toLowerCase().includes(receiptSearch.toLowerCase())
    );
    if (found) setViewSale(found);
  };

  const voidSale = async (id: string) => {
    if (!confirm('Void this sale? Stock will be restored.')) return;
    await apiRequest(`/api/pos/sales/${id}/void`, {
      method: 'POST',
      token,
      body: JSON.stringify({ reason: 'Voided from POS' }),
    });
    load();
    setViewSale(null);
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <Box sx={{ minWidth: 200 }}>
          <StoreSelect value={storeId} onChange={setStoreId} />
        </Box>
        <TextField
          size="small"
          label="Receipt #"
          value={receiptSearch}
          onChange={(e) => setReceiptSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && searchReceipt()}
        />
        <Button variant="outlined" onClick={searchReceipt}>
          Find
        </Button>
      </Box>

      <Table sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
        <TableHead>
          <TableRow>
            <TableCell>Receipt</TableCell>
            <TableCell>Date</TableCell>
            <TableCell>Cashier</TableCell>
            <TableCell>Total</TableCell>
            <TableCell>Status</TableCell>
            <TableCell align="right">Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {sales.map((s) => (
            <TableRow key={s.id} hover>
              <TableCell>{s.receiptNumber}</TableCell>
              <TableCell>{new Date(s.createdAt).toLocaleString()}</TableCell>
              <TableCell>{s.cashier.fullName}</TableCell>
              <TableCell>{formatAmount(s.totalAmount, currencySymbol)}</TableCell>
              <TableCell>
                <Chip
                  label={s.status}
                  size="small"
                  color={s.status === 'VOIDED' ? 'error' : 'success'}
                />
              </TableCell>
              <TableCell align="right">
                <Button size="small" onClick={() => setViewSale(s)}>
                  Receipt
                </Button>
                {canVoid && s.status === 'COMPLETED' && (
                  <Button size="small" color="error" onClick={() => voidSale(s.id)}>
                    Void
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={!!viewSale} onClose={() => setViewSale(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Sale Receipt</DialogTitle>
        <DialogContent>
          {viewSale && (
            <ReceiptView sale={viewSale} token={token} onClose={() => setViewSale(null)} />
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
