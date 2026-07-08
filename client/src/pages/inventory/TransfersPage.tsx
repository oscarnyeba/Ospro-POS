import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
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
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';
import type { Store } from '@/types';

type Transfer = {
  id: string;
  transferNumber: string;
  status: string;
  fromStore: { code: string; name: string };
  toStore: { code: string; name: string };
  lines: { quantity: number; variant: { product: { name: string }; sku: string } }[];
};

type Product = { variants: { id: string; sku: string; label: string }[]; name: string };

const statusColor: Record<string, 'default' | 'warning' | 'info' | 'success'> = {
  PENDING: 'warning',
  APPROVED: 'info',
  DISPATCHED: 'default',
  RECEIVED: 'success',
};

export function TransfersPage() {
  const { token } = useAppSelector((s) => s.auth);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    fromStoreId: '',
    toStoreId: '',
    variantId: '',
    quantity: '1',
  });

  const load = () =>
    apiRequest<{ transfers: Transfer[] }>('/api/stock-transfers', { token }).then((r) =>
      setTransfers(r.transfers)
    );

  useEffect(() => {
    apiRequest<{ stores: Store[] }>('/api/stores', { token }).then((r) => setStores(r.stores));
    load().catch(console.error);
  }, [token]);

  useEffect(() => {
    if (form.fromStoreId) {
      apiRequest<{ products: Product[] }>(`/api/products?storeId=${form.fromStoreId}`, { token }).then(
        (r) => setProducts(r.products)
      );
    }
  }, [form.fromStoreId, token]);

  const variantOptions = products.flatMap((p) =>
    p.variants.map((v) => ({ id: v.id, label: `${p.name} — ${v.label}` }))
  );

  const create = async () => {
    await apiRequest('/api/stock-transfers', {
      method: 'POST',
      token,
      body: JSON.stringify({
        fromStoreId: form.fromStoreId,
        toStoreId: form.toStoreId,
        lines: [{ variantId: form.variantId, quantity: Number(form.quantity) }],
      }),
    });
    setOpen(false);
    load();
  };

  const action = async (id: string, step: 'approve' | 'dispatch' | 'receive') => {
    await apiRequest(`/api/stock-transfers/${id}/${step}`, { method: 'POST', token });
    load();
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setOpen(true)}>
          New Transfer
        </Button>
      </Box>

      <Table sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
        <TableHead>
          <TableRow>
            <TableCell>Transfer #</TableCell>
            <TableCell>From</TableCell>
            <TableCell>To</TableCell>
            <TableCell>Status</TableCell>
            <TableCell align="right">Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {transfers.map((t) => (
            <TableRow key={t.id} hover>
              <TableCell>{t.transferNumber}</TableCell>
              <TableCell>{t.fromStore.code}</TableCell>
              <TableCell>{t.toStore.code}</TableCell>
              <TableCell>
                <Chip label={t.status} size="small" color={statusColor[t.status] ?? 'default'} />
              </TableCell>
              <TableCell align="right">
                {t.status === 'PENDING' && (
                  <Button size="small" onClick={() => action(t.id, 'approve')}>Approve</Button>
                )}
                {t.status === 'APPROVED' && (
                  <Button size="small" onClick={() => action(t.id, 'dispatch')}>Dispatch</Button>
                )}
                {t.status === 'DISPATCHED' && (
                  <Button size="small" color="success" onClick={() => action(t.id, 'receive')}>
                    Confirm Receipt
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Stock Transfer</DialogTitle>
        <DialogContent>
          <FormControl fullWidth margin="dense">
            <InputLabel>From Store</InputLabel>
            <Select value={form.fromStoreId} label="From Store" onChange={(e) => setForm({ ...form, fromStoreId: e.target.value })}>
              {stores.map((s) => (
                <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl fullWidth margin="dense">
            <InputLabel>To Store</InputLabel>
            <Select value={form.toStoreId} label="To Store" onChange={(e) => setForm({ ...form, toStoreId: e.target.value })}>
              {stores.filter((s) => s.id !== form.fromStoreId).map((s) => (
                <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl fullWidth margin="dense">
            <InputLabel>Variant</InputLabel>
            <Select value={form.variantId} label="Variant" onChange={(e) => setForm({ ...form, variantId: e.target.value })}>
              {variantOptions.map((v) => (
                <MenuItem key={v.id} value={v.id}>{v.label}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField fullWidth label="Quantity" type="number" margin="dense" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={create}>Create</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
