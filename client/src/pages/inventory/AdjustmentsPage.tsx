import { useEffect, useState } from 'react';
import {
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
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';
import { StoreSelect } from '@/components/StoreSelect';

type Adjustment = {
  id: string;
  quantityChange: number;
  reason: string;
  notes?: string | null;
  createdAt: string;
  variant: { sku: string; product: { name: string } };
  createdBy: { fullName: string };
};

type Product = { name: string; variants: { id: string; sku: string; label: string }[] };

const reasons = ['DAMAGED', 'EXPIRED', 'LOST', 'THEFT', 'OTHER'] as const;

export function AdjustmentsPage() {
  const { token } = useAppSelector((s) => s.auth);
  const [storeId, setStoreId] = useState('');
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    variantId: '',
    quantityChange: '',
    reason: 'DAMAGED' as (typeof reasons)[number],
    notes: '',
  });

  const load = () => {
    const params = storeId ? `?storeId=${storeId}` : '';
    apiRequest<{ adjustments: Adjustment[] }>(`/api/stock-adjustments${params}`, { token }).then(
      (r) => setAdjustments(r.adjustments)
    );
  };

  useEffect(() => {
    load();
  }, [token, storeId]);

  useEffect(() => {
    if (storeId) {
      apiRequest<{ products: Product[] }>(`/api/products?storeId=${storeId}`, { token }).then((r) =>
        setProducts(r.products)
      );
    }
  }, [storeId, token]);

  const variantOptions = products.flatMap((p) =>
    p.variants.map((v) => ({ id: v.id, label: `${p.name} — ${v.label}` }))
  );

  const save = async () => {
    await apiRequest('/api/stock-adjustments', {
      method: 'POST',
      token,
      body: JSON.stringify({
        storeId,
        variantId: form.variantId,
        quantityChange: Number(form.quantityChange),
        reason: form.reason,
        notes: form.notes,
      }),
    });
    setOpen(false);
    load();
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
        <Box sx={{ minWidth: 200 }}>
          <StoreSelect value={storeId} onChange={setStoreId} />
        </Box>
        <Box sx={{ flexGrow: 1 }} />
        <Button variant="contained" startIcon={<AddIcon />} disabled={!storeId} onClick={() => setOpen(true)}>
          New Adjustment
        </Button>
      </Box>

      <Table sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
        <TableHead>
          <TableRow>
            <TableCell>Date</TableCell>
            <TableCell>Product</TableCell>
            <TableCell>Change</TableCell>
            <TableCell>Reason</TableCell>
            <TableCell>By</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {adjustments.map((a) => (
            <TableRow key={a.id} hover>
              <TableCell>{new Date(a.createdAt).toLocaleString()}</TableCell>
              <TableCell>{a.variant.product.name} ({a.variant.sku})</TableCell>
              <TableCell>{a.quantityChange > 0 ? `+${a.quantityChange}` : a.quantityChange}</TableCell>
              <TableCell>{a.reason}</TableCell>
              <TableCell>{a.createdBy.fullName}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Stock Adjustment</DialogTitle>
        <DialogContent>
          <FormControl fullWidth margin="dense">
            <InputLabel>Product</InputLabel>
            <Select value={form.variantId} label="Product" onChange={(e) => setForm({ ...form, variantId: e.target.value })}>
              {variantOptions.map((v) => (
                <MenuItem key={v.id} value={v.id}>{v.label}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField fullWidth label="Quantity Change (+/-)" type="number" margin="dense" value={form.quantityChange} onChange={(e) => setForm({ ...form, quantityChange: e.target.value })} helperText="Negative reduces stock" />
          <FormControl fullWidth margin="dense">
            <InputLabel>Reason</InputLabel>
            <Select value={form.reason} label="Reason" onChange={(e) => setForm({ ...form, reason: e.target.value as typeof form.reason })}>
              {reasons.map((r) => (
                <MenuItem key={r} value={r}>{r}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField fullWidth label="Notes" margin="dense" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={save}>Save</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
