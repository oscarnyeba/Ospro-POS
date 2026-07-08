import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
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

type Supplier = {
  id: string;
  name: string;
  contactPerson?: string | null;
  phoneNumber?: string | null;
  email?: string | null;
  address?: string | null;
  purchaseOrderCount?: number;
};

const empty = { name: '', contactPerson: '', phoneNumber: '', email: '', address: '' };

export function SuppliersPage() {
  const { token } = useAppSelector((s) => s.auth);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);

  const load = () =>
    apiRequest<{ suppliers: Supplier[] }>('/api/suppliers', { token }).then((r) =>
      setSuppliers(r.suppliers)
    );

  useEffect(() => {
    load().catch(console.error);
  }, [token]);

  const save = async () => {
    await apiRequest('/api/suppliers', { method: 'POST', token, body: JSON.stringify(form) });
    setOpen(false);
    setForm(empty);
    load();
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setOpen(true)}>
          Add Supplier
        </Button>
      </Box>

      <Table sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
        <TableHead>
          <TableRow>
            <TableCell>Name</TableCell>
            <TableCell>Contact</TableCell>
            <TableCell>Phone</TableCell>
            <TableCell>Email</TableCell>
            <TableCell>POs</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {suppliers.map((s) => (
            <TableRow key={s.id} hover>
              <TableCell>{s.name}</TableCell>
              <TableCell>{s.contactPerson ?? '—'}</TableCell>
              <TableCell>{s.phoneNumber ?? '—'}</TableCell>
              <TableCell>{s.email ?? '—'}</TableCell>
              <TableCell>{s.purchaseOrderCount ?? 0}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>New Supplier</DialogTitle>
        <DialogContent>
          <TextField fullWidth label="Name" margin="dense" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextField fullWidth label="Contact Person" margin="dense" value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
          <TextField fullWidth label="Phone" margin="dense" value={form.phoneNumber} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} />
          <TextField fullWidth label="Email" margin="dense" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <TextField fullWidth label="Address" margin="dense" multiline value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={save}>Save</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
