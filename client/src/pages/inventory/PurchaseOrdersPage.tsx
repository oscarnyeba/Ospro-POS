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
import { StoreSelect } from '@/components/StoreSelect';

type PO = {
  id: string;
  orderNumber: string;
  status: string;
  supplier: { name: string };
  store: { name: string; code: string };
  lines: { id: string; quantity: number; receivedQuantity: number; variant: { sku: string; product: { name: string } } }[];
};

type Supplier = { id: string; name: string };
type Product = { id: string; name: string; variants: { id: string; sku: string; label: string }[] };

const statusColor: Record<string, 'default' | 'warning' | 'info' | 'success'> = {
  DRAFT: 'default',
  PENDING: 'warning',
  APPROVED: 'info',
  RECEIVED: 'success',
};

export function PurchaseOrdersPage() {
  const { token } = useAppSelector((s) => s.auth);
  const [storeId, setStoreId] = useState('');
  const [orders, setOrders] = useState<PO[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    supplierId: '',
    variantId: '',
    quantity: '1',
    costPrice: '',
  });

  const load = () => {
    const params = storeId ? `?storeId=${storeId}` : '';
    apiRequest<{ purchaseOrders: PO[] }>(`/api/purchase-orders${params}`, { token }).then((r) =>
      setOrders(r.purchaseOrders)
    );
  };

  useEffect(() => {
    if (!token) return;
    apiRequest<{ suppliers: Supplier[] }>('/api/suppliers', { token }).then((r) =>
      setSuppliers(r.suppliers)
    );
  }, [token]);

  useEffect(() => {
    if (storeId && token) {
      apiRequest<{ products: Product[] }>(`/api/products?storeId=${storeId}`, { token }).then((r) =>
        setProducts(r.products)
      );
    }
  }, [storeId, token]);

  useEffect(() => {
    load();
  }, [token, storeId]);

  const variantOptions = products.flatMap((p) =>
    p.variants.map((v) => ({ id: v.id, label: `${p.name} — ${v.label} (${v.sku})` }))
  );

  const createPO = async () => {
    await apiRequest('/api/purchase-orders', {
      method: 'POST',
      token,
      body: JSON.stringify({
        supplierId: form.supplierId,
        storeId,
        lines: [
          {
            variantId: form.variantId,
            quantity: Number(form.quantity),
            costPrice: Number(form.costPrice),
          },
        ],
      }),
    });
    setOpen(false);
    load();
  };

  const action = async (id: string, step: 'submit' | 'approve' | 'receive') => {
    await apiRequest(`/api/purchase-orders/${id}/${step}`, { method: 'POST', token });
    load();
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, mb: 2, alignItems: 'center' }}>
        <Box sx={{ minWidth: 200 }}>
          <StoreSelect value={storeId} onChange={setStoreId} />
        </Box>
        <Box sx={{ flexGrow: 1 }} />
        <Button variant="contained" startIcon={<AddIcon />} disabled={!storeId} onClick={() => setOpen(true)}>
          New Purchase Order
        </Button>
      </Box>

      <Table sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
        <TableHead>
          <TableRow>
            <TableCell>Order #</TableCell>
            <TableCell>Supplier</TableCell>
            <TableCell>Store</TableCell>
            <TableCell>Status</TableCell>
            <TableCell>Items</TableCell>
            <TableCell align="right">Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {orders.map((o) => (
            <TableRow key={o.id} hover>
              <TableCell>{o.orderNumber}</TableCell>
              <TableCell>{o.supplier.name}</TableCell>
              <TableCell>{o.store.code}</TableCell>
              <TableCell>
                <Chip label={o.status} size="small" color={statusColor[o.status] ?? 'default'} />
              </TableCell>
              <TableCell>{o.lines.length} line(s)</TableCell>
              <TableCell align="right">
                {o.status === 'DRAFT' && (
                  <Button size="small" onClick={() => action(o.id, 'submit')}>Submit</Button>
                )}
                {o.status === 'PENDING' && (
                  <Button size="small" onClick={() => action(o.id, 'approve')}>Approve</Button>
                )}
                {o.status === 'APPROVED' && (
                  <Button size="small" color="success" onClick={() => action(o.id, 'receive')}>
                    Receive Goods
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Purchase Order</DialogTitle>
        <DialogContent>
          <FormControl fullWidth margin="dense">
            <InputLabel>Supplier</InputLabel>
            <Select value={form.supplierId} label="Supplier" onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
              {suppliers.map((s) => (
                <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl fullWidth margin="dense">
            <InputLabel>Product Variant</InputLabel>
            <Select value={form.variantId} label="Product Variant" onChange={(e) => setForm({ ...form, variantId: e.target.value })}>
              {variantOptions.map((v) => (
                <MenuItem key={v.id} value={v.id}>{v.label}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField fullWidth label="Quantity" type="number" margin="dense" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
          <TextField fullWidth label="Cost Price" type="number" margin="dense" value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: e.target.value })} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={createPO}>Create</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
