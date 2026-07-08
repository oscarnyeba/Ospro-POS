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
  Typography,
  Alert,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';
import { StoreSelect } from '@/components/StoreSelect';
import { colors } from '@/theme';
import { formatAmount } from '@/utils/currency';

type Department = { id: string; name: string; subDepartments: { id: string; name: string }[] };
type ProductVariant = {
  id: string;
  sku: string;
  label: string;
  quantity: number;
  isLowStock: boolean;
  costPrice: number;
  sellingPrice: number;
};
type Product = {
  id: string;
  name: string;
  sku: string;
  costPrice: number;
  sellingPrice: number;
  reorderLevel: number;
  isActive: boolean;
  department?: { name: string } | null;
  variants: ProductVariant[];
};

export function ProductsPage() {
  const { token } = useAppSelector((s) => s.auth);
  const { currencySymbol } = useAppSelector((s) => s.settings.settings);
  const [storeId, setStoreId] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    sku: '',
    barcode: '',
    departmentId: '',
    subDepartmentId: '',
    costPrice: '',
    sellingPrice: '',
    reorderLevel: '10',
    initialStock: '0',
    color: '',
    size: '',
  });

  const load = () => {
    if (!token) return;
    const params = new URLSearchParams();
    if (storeId) params.set('storeId', storeId);
    if (search) params.set('search', search);
    if (lowStockOnly) params.set('lowStock', 'true');
    apiRequest<{ products: Product[] }>(`/api/products?${params}`, { token }).then((r) =>
      setProducts(r.products)
    );
  };

  useEffect(() => {
    if (!token) return;
    apiRequest<{ departments: Department[] }>('/api/departments', { token }).then((r) =>
      setDepartments(r.departments)
    );
  }, [token]);

  useEffect(() => {
    load();
  }, [token, storeId, search, lowStockOnly]);

  const subDepts =
    departments.find((d) => d.id === form.departmentId)?.subDepartments ?? [];

  const handleCreate = async () => {
    try {
      setError('');
      const variants =
        form.color || form.size
          ? [
              {
                color: form.color || undefined,
                size: form.size || undefined,
                initialStock: Number(form.initialStock) || 0,
              },
            ]
          : [{ initialStock: Number(form.initialStock) || 0 }];

      await apiRequest('/api/products', {
        method: 'POST',
        token,
        body: JSON.stringify({
          name: form.name,
          sku: form.sku,
          barcode: form.barcode || undefined,
          departmentId: form.departmentId || null,
          subDepartmentId: form.subDepartmentId || null,
          costPrice: Number(form.costPrice),
          sellingPrice: Number(form.sellingPrice),
          reorderLevel: Number(form.reorderLevel),
          storeId: storeId || undefined,
          variants,
        }),
      });
      setOpen(false);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create product');
    }
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 2, alignItems: 'center' }}>
        <Box sx={{ minWidth: 200 }}>
          <StoreSelect value={storeId} onChange={setStoreId} />
        </Box>
        <TextField
          size="small"
          placeholder="Search products..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          InputProps={{
            startAdornment: <SearchIcon color="action" sx={{ mr: 1 }} />,
          }}
        />
        <Button
          variant={lowStockOnly ? 'contained' : 'outlined'}
          color="warning"
          onClick={() => setLowStockOnly(!lowStockOnly)}
        >
          Low Stock Only
        </Button>
        <Box sx={{ flexGrow: 1 }} />
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setOpen(true)}>
          Add Product
        </Button>
      </Box>

      <Table sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
        <TableHead>
          <TableRow>
            <TableCell>Product</TableCell>
            <TableCell>SKU</TableCell>
            <TableCell>Department</TableCell>
            <TableCell>Variants</TableCell>
            <TableCell align="right">Stock</TableCell>
            <TableCell align="right">Cost / Sell</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {products.map((p) =>
            p.variants.map((v, idx) => (
              <TableRow key={`${p.id}-${v.id}`} hover>
                {idx === 0 && (
                  <TableCell rowSpan={p.variants.length}>{p.name}</TableCell>
                )}
                {idx === 0 && (
                  <TableCell rowSpan={p.variants.length}>{p.sku}</TableCell>
                )}
                {idx === 0 && (
                  <TableCell rowSpan={p.variants.length}>
                    {p.department?.name ?? '—'}
                  </TableCell>
                )}
                <TableCell>{v.label}</TableCell>
                <TableCell align="right">
                  <Chip
                    label={v.quantity}
                    size="small"
                    color={v.isLowStock ? 'warning' : 'default'}
                    sx={v.quantity === 0 ? { bgcolor: colors.danger, color: '#fff' } : undefined}
                  />
                </TableCell>
                <TableCell align="right">
                  {formatAmount(v.costPrice, currencySymbol)} /{' '}
                  {formatAmount(v.sellingPrice, currencySymbol)}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>New Product</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <TextField fullWidth label="Product Name" margin="dense" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextField fullWidth label="SKU" margin="dense" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
          <TextField fullWidth label="Barcode" margin="dense" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} />
          <FormControl fullWidth margin="dense">
            <InputLabel>Department</InputLabel>
            <Select value={form.departmentId} label="Department" onChange={(e) => setForm({ ...form, departmentId: e.target.value, subDepartmentId: '' })}>
              <MenuItem value="">None</MenuItem>
              {departments.map((d) => (
                <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl fullWidth margin="dense">
            <InputLabel>Sub Department</InputLabel>
            <Select value={form.subDepartmentId} label="Sub Department" onChange={(e) => setForm({ ...form, subDepartmentId: e.target.value })}>
              <MenuItem value="">None</MenuItem>
              {subDepts.map((s) => (
                <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField fullWidth label="Cost Price" type="number" margin="dense" value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: e.target.value })} />
          <TextField fullWidth label="Selling Price" type="number" margin="dense" value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })} />
          <TextField fullWidth label="Reorder Level" type="number" margin="dense" value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })} />
          <TextField fullWidth label="Initial Stock" type="number" margin="dense" value={form.initialStock} onChange={(e) => setForm({ ...form, initialStock: e.target.value })} helperText="Requires store selected above" />
          <Typography variant="subtitle2" sx={{ mt: 2 }}>Variant (optional)</Typography>
          <TextField fullWidth label="Color" margin="dense" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
          <TextField fullWidth label="Size" margin="dense" value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value })} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleCreate}>Create</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
