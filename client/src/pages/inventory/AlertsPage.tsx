import { useEffect, useState } from 'react';
import {
  Box,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  Alert,
} from '@mui/material';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';
import { StoreSelect } from '@/components/StoreSelect';
import { colors } from '@/theme';

type Alert = {
  storeId: string;
  variantId: string;
  productName: string;
  variantLabel: string;
  sku: string;
  quantity: number;
  reorderLevel: number;
  status: 'LOW' | 'OUT';
};

export function AlertsPage() {
  const { token } = useAppSelector((s) => s.auth);
  const [storeId, setStoreId] = useState('');
  const [alerts, setAlerts] = useState<Alert[]>([]);

  useEffect(() => {
    if (!token) return;
    const params = storeId ? `?storeId=${storeId}` : '';
    apiRequest<{ alerts: Alert[] }>(`/api/inventory/alerts${params}`, { token }).then((r) =>
      setAlerts(r.alerts)
    );
  }, [token, storeId]);

  const outCount = alerts.filter((a) => a.status === 'OUT').length;
  const lowCount = alerts.filter((a) => a.status === 'LOW').length;

  return (
    <Box>
      <Box sx={{ minWidth: 200, mb: 2 }}>
        <StoreSelect value={storeId} onChange={setStoreId} />
      </Box>

      {outCount > 0 && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {outCount} item(s) out of stock
        </Alert>
      )}
      {lowCount > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {lowCount} item(s) below reorder level
        </Alert>
      )}

      <Table sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
        <TableHead>
          <TableRow>
            <TableCell>Product</TableCell>
            <TableCell>Variant</TableCell>
            <TableCell>SKU</TableCell>
            <TableCell align="right">On Hand</TableCell>
            <TableCell align="right">Reorder Level</TableCell>
            <TableCell>Status</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {alerts.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6}>
                <Typography color="text.secondary" align="center" py={4}>
                  No reorder alerts — stock levels look healthy.
                </Typography>
              </TableCell>
            </TableRow>
          ) : (
            alerts.map((a) => (
              <TableRow key={`${a.storeId}-${a.variantId}`} hover>
                <TableCell>{a.productName}</TableCell>
                <TableCell>{a.variantLabel}</TableCell>
                <TableCell>{a.sku}</TableCell>
                <TableCell align="right">{a.quantity}</TableCell>
                <TableCell align="right">{a.reorderLevel}</TableCell>
                <TableCell>
                  <Chip
                    label={a.status === 'OUT' ? 'Out of Stock' : 'Low Stock'}
                    size="small"
                    sx={{
                      bgcolor: a.status === 'OUT' ? colors.danger : colors.warning,
                      color: '#fff',
                    }}
                  />
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Box>
  );
}
