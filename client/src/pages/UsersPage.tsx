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
  Switch,
  FormControlLabel,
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
import { apiRequest } from '@/api/client';
import type { Role, Store } from '@/types';

type UserRow = {
  id: string;
  fullName: string;
  username: string;
  email: string;
  phoneNumber?: string | null;
  isActive: boolean;
  role: { id: string; name: string };
  stores: { id: string; name: string; code: string }[];
};

const emptyForm = {
  fullName: '',
  username: '',
  email: '',
  phoneNumber: '',
  password: '',
  roleId: '',
  storeIds: [] as string[],
  isActive: true,
};

export function UsersPage() {
  const { token } = useAppSelector((s) => s.auth);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');

  const load = async () => {
    const [u, r, s] = await Promise.all([
      apiRequest<{ users: UserRow[] }>('/api/users', { token }),
      apiRequest<{ roles: Role[] }>('/api/roles', { token }),
      apiRequest<{ stores: Store[] }>('/api/stores', { token }),
    ]);
    setUsers(u.users);
    setRoles(r.roles);
    setStores(s.stores);
  };

  useEffect(() => {
    load().catch(console.error);
  }, [token]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, roleId: roles[0]?.id ?? '' });
    setError('');
    setOpen(true);
  };

  const openEdit = (user: UserRow) => {
    setEditing(user);
    setForm({
      fullName: user.fullName,
      username: user.username,
      email: user.email,
      phoneNumber: user.phoneNumber ?? '',
      password: '',
      roleId: user.role.id,
      storeIds: user.stores.map((s) => s.id),
      isActive: user.isActive,
    });
    setError('');
    setOpen(true);
  };

  const handleSave = async () => {
    try {
      setError('');
      if (editing) {
        const body: Record<string, unknown> = {
          fullName: form.fullName,
          username: form.username,
          email: form.email,
          phoneNumber: form.phoneNumber,
          roleId: form.roleId,
          storeIds: form.storeIds,
          isActive: form.isActive,
        };
        if (form.password) body.password = form.password;
        await apiRequest(`/api/users/${editing.id}`, {
          method: 'PATCH',
          token,
          body: JSON.stringify(body),
        });
      } else {
        await apiRequest('/api/users', {
          method: 'POST',
          token,
          body: JSON.stringify(form),
        });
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
        <Typography variant="h5">User Management</Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
          Add User
        </Button>
      </Box>

      <Table component="div" sx={{ bgcolor: 'background.paper', borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
        <TableHead>
          <TableRow>
            <TableCell>Name</TableCell>
            <TableCell>Username</TableCell>
            <TableCell>Email</TableCell>
            <TableCell>Role</TableCell>
            <TableCell>Stores</TableCell>
            <TableCell>Status</TableCell>
            <TableCell align="right">Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {users.map((u) => (
            <TableRow key={u.id} hover>
              <TableCell>{u.fullName}</TableCell>
              <TableCell>{u.username}</TableCell>
              <TableCell>{u.email}</TableCell>
              <TableCell>{u.role.name}</TableCell>
              <TableCell>{u.stores.map((s) => s.code).join(', ') || '—'}</TableCell>
              <TableCell>
                <Chip
                  label={u.isActive ? 'Active' : 'Inactive'}
                  color={u.isActive ? 'success' : 'default'}
                  size="small"
                />
              </TableCell>
              <TableCell align="right">
                <Button size="small" onClick={() => openEdit(u)}>
                  Edit
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editing ? 'Edit User' : 'Create User'}</DialogTitle>
        <DialogContent>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <TextField fullWidth label="Full Name" margin="dense" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          <TextField fullWidth label="Username" margin="dense" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
          <TextField fullWidth label="Email" margin="dense" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <TextField fullWidth label="Phone" margin="dense" value={form.phoneNumber} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} />
          <TextField fullWidth label={editing ? 'New Password (optional)' : 'Password'} type="password" margin="dense" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <FormControl fullWidth margin="dense">
            <InputLabel>Role</InputLabel>
            <Select value={form.roleId} label="Role" onChange={(e) => setForm({ ...form, roleId: e.target.value })}>
              {roles.map((r) => (
                <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl fullWidth margin="dense">
            <InputLabel>Stores</InputLabel>
            <Select
              multiple
              value={form.storeIds}
              label="Stores"
              onChange={(e) => setForm({ ...form, storeIds: e.target.value as string[] })}
            >
              {stores.map((s) => (
                <MenuItem key={s.id} value={s.id}>{s.name} ({s.code})</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControlLabel
            control={<Switch checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />}
            label="Active"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleSave}>Save</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
