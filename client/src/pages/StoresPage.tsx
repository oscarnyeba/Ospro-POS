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
import { useAppSelector } from '@/hooks/redux';
import { hasPermission } from '@/store/authSlice';
import { apiRequest } from '@/api/client';
import type { Store } from '@/types';

const emptyForm = {
  name: '',
  code: '',
  address: '',
  contactNumber: '',
  email: '',
  status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
};

export function StoresPage() {
  const { token, user } = useAppSelector((s) => s.auth);
  const canManage = hasPermission(user, 'stores.manage');
  const [stores, setStores] = useState<Store[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Store | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');

  const load = () =>
    apiRequest<{ stores: Store[] }>('/api/stores', { token }).then((r) => setStores(r.stores));

  useEffect(() => {
    load().catch(console.error);
  }, [token]);

  const handleSave = async () => {
    try {
      setError('');
      if (editing) {
        await apiRequest(`/api/stores/${editing.id}`, {
          method: 'PATCH',
          token,
          body: JSON.stringify(form),
        });
      } else {
        await apiRequest('/api/stores', { method: 'POST', token, body: JSON.stringify(form) });
      }
      setOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
        <Typography variant="h5">Store Management</Typography>
        {canManage && (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => {
              setEditing(null);
              setForm(emptyForm);
              setOpen(true);
            }}
          >
            Add Store
          </Button>
        )}
      </Box>

      <Table sx={{ bgcolor: 'background.paper', borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
        <TableHead>
          <TableRow>
            <TableCell>Name</TableCell>
            <TableCell>Code</TableCell>
            <TableCell>Address</TableCell>
            <TableCell>Manager</TableCell>
            <TableCell>Status</TableCell>
            {canManage && <TableCell align="right">Actions</TableCell>}
          </TableRow>
        </TableHead>
        <TableBody>
          {stores.map((s) => (
            <TableRow key={s.id} hover>
              <TableCell>{s.name}</TableCell>
              <TableCell>{s.code}</TableCell>
              <TableCell>{s.address ?? '—'}</TableCell>
              <TableCell>{s.manager?.fullName ?? '—'}</TableCell>
              <TableCell>
                <Chip
                  label={s.status}
                  size="small"
                  color={s.status === 'ACTIVE' ? 'success' : 'default'}
                />
              </TableCell>
              {canManage && (
                <TableCell align="right">
                  <Button
                    size="small"
                    onClick={() => {
                      setEditing(s);
                      setForm({
                        name: s.name,
                        code: s.code,
                        address: s.address ?? '',
                        contactNumber: s.contactNumber ?? '',
                        email: s.email ?? '',
                        status: s.status,
                      });
                      setOpen(true);
                    }}
                  >
                    Edit
                  </Button>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editing ? 'Edit Store' : 'Create Store'}</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <TextField fullWidth label="Store Name" margin="dense" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextField fullWidth label="Store Code" margin="dense" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} disabled={!!editing} />
          <TextField fullWidth label="Address" margin="dense" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <TextField fullWidth label="Contact Number" margin="dense" value={form.contactNumber} onChange={(e) => setForm({ ...form, contactNumber: e.target.value })} />
          <TextField fullWidth label="Email" margin="dense" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <FormControl fullWidth margin="dense">
            <InputLabel>Status</InputLabel>
            <Select value={form.status} label="Status" onChange={(e) => setForm({ ...form, status: e.target.value as 'ACTIVE' | 'INACTIVE' })}>
              <MenuItem value="ACTIVE">Active</MenuItem>
              <MenuItem value="INACTIVE">Inactive</MenuItem>
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleSave}>Save</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
