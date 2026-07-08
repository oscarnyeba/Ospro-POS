import { useEffect, useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Chip,
  Grid,
  Typography,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  FormControlLabel,
  Checkbox,
  Alert,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import { useAppSelector } from '@/hooks/redux';
import { hasPermission } from '@/store/authSlice';
import { apiRequest } from '@/api/client';
import type { Role } from '@/types';

type SystemPermission = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
};

export function RolesPage() {
  const { token, user } = useAppSelector((s) => s.auth);
  const [roles, setRoles] = useState<Role[]>([]);
  const [systemPermissions, setSystemPermissions] = useState<SystemPermission[]>([]);
  
  // Dialog state
  const [editOpen, setEditOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<string[]>([]);
  
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const canManage = hasPermission(user, 'roles.manage');

  const loadRoles = () => {
    apiRequest<{ roles: Role[] }>('/api/roles', { token })
      .then((r) => setRoles(r.roles))
      .catch(console.error);
  };

  useEffect(() => {
    loadRoles();
    
    // Fetch all available permissions in system
    apiRequest<{ permissions: SystemPermission[] }>('/api/roles/permissions', { token })
      .then((r) => setSystemPermissions(r.permissions))
      .catch(console.error);
  }, [token]);

  const handleEditClick = (role: Role) => {
    setEditingRole(role);
    setRoleName(role.name);
    setRoleDescription(role.description ?? '');
    setSelectedPermissionIds(role.permissions.map((p) => p.id));
    setError('');
    setSuccess('');
    setEditOpen(true);
  };

  const handlePermissionToggle = (permId: string) => {
    setSelectedPermissionIds((prev) =>
      prev.includes(permId) ? prev.filter((id) => id !== permId) : [...prev, permId]
    );
  };

  const handleSave = async () => {
    if (!editingRole) return;
    
    setError('');
    setSuccess('');
    
    try {
      await apiRequest(`/api/roles/${editingRole.id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          name: roleName,
          description: roleDescription,
          permissionIds: selectedPermissionIds,
        }),
      });
      
      setSuccess('Role updated successfully!');
      loadRoles();
      setTimeout(() => setEditOpen(false), 800);
    } catch (err: any) {
      setError(err.message ?? 'Failed to update role');
    }
  };

  return (
    <Box>
      <Typography variant="h5" gutterBottom>
        Roles & Permissions
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        System roles defined per SRS: System Administrator, Store Manager, Inventory Officer, Cashier.
      </Typography>

      <Grid container spacing={2}>
        {roles.map((role) => (
          <Grid key={role.id} size={{ xs: 12, md: 6 }}>
            <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider', height: '100%' }}>
              <CardContent>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography variant="h6">{role.name}</Typography>
                    {canManage && (
                      <IconButton size="small" onClick={() => handleEditClick(role)} color="primary">
                        <EditIcon fontSize="small" />
                      </IconButton>
                    )}
                  </Box>
                  <Chip label={`${role.userCount ?? 0} users`} size="small" />
                </Box>
                {role.description && (
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    {role.description}
                  </Typography>
                )}
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                  {role.permissions.map((p) => (
                    <Chip key={p.id} label={p.name} size="small" variant="outlined" />
                  ))}
                </Box>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Edit Role Dialog */}
      <Dialog open={editOpen} onClose={() => setEditOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Edit Role: {editingRole?.name}</DialogTitle>
        <DialogContent dividers>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}
          
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mb: 3 }}>
            <TextField
              label="Role Name"
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              fullWidth
              required
            />
            <TextField
              label="Description"
              value={roleDescription}
              onChange={(e) => setRoleDescription(e.target.value)}
              fullWidth
              multiline
              rows={2}
            />
          </Box>

          <Typography variant="subtitle1" fontWeight={600} gutterBottom>
            Permissions
          </Typography>
          <Grid container spacing={1}>
            {systemPermissions.map((perm) => (
              <Grid size={{ xs: 12, sm: 6, md: 4 }} key={perm.id}>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={selectedPermissionIds.includes(perm.id)}
                      onChange={() => handlePermissionToggle(perm.id)}
                      color="primary"
                    />
                  }
                  label={
                    <Box>
                      <Typography variant="body2" fontWeight={500}>
                        {perm.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block">
                        {perm.code}
                      </Typography>
                    </Box>
                  }
                />
              </Grid>
            ))}
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleSave} disabled={!roleName.trim()}>
            Save Changes
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
