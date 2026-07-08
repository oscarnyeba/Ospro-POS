import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  TextField,
  Typography,
  List,
  ListItem,
  ListItemText,
  IconButton,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';

type Department = {
  id: string;
  name: string;
  subDepartments: { id: string; name: string }[];
  _count?: { products: number };
};

export function DepartmentsPage() {
  const { token } = useAppSelector((s) => s.auth);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [openDept, setOpenDept] = useState(false);
  const [openSub, setOpenSub] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [subName, setSubName] = useState('');

  const load = () =>
    apiRequest<{ departments: Department[] }>('/api/departments', { token }).then((r) =>
      setDepartments(r.departments)
    );

  useEffect(() => {
    load().catch(console.error);
  }, [token]);

  const createDept = async () => {
    await apiRequest('/api/departments', { method: 'POST', token, body: JSON.stringify({ name }) });
    setOpenDept(false);
    setName('');
    load();
  };

  const createSub = async () => {
    if (!openSub) return;
    await apiRequest(`/api/departments/${openSub}/sub-departments`, {
      method: 'POST',
      token,
      body: JSON.stringify({ name: subName }),
    });
    setOpenSub(null);
    setSubName('');
    load();
  };

  const deleteDept = async (id: string) => {
    await apiRequest(`/api/departments/${id}`, { method: 'DELETE', token });
    load();
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setOpenDept(true)}>
          Add Department
        </Button>
      </Box>

      <Grid container spacing={2}>
        {departments.map((d) => (
          <Grid key={d.id} size={{ xs: 12, md: 6 }}>
            <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider' }}>
              <CardContent>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="h6">{d.name}</Typography>
                  <Box>
                    <Chip label={`${d._count?.products ?? 0} products`} size="small" sx={{ mr: 1 }} />
                    <IconButton size="small" onClick={() => deleteDept(d.id)}>
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Box>
                </Box>
                <List dense>
                  {d.subDepartments.map((s) => (
                    <ListItem key={s.id}>
                      <ListItemText primary={s.name} />
                    </ListItem>
                  ))}
                </List>
                <Button size="small" onClick={() => setOpenSub(d.id)}>
                  + Sub-department
                </Button>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Dialog open={openDept} onClose={() => setOpenDept(false)}>
        <DialogTitle>New Department</DialogTitle>
        <DialogContent>
          <TextField fullWidth label="Name" margin="dense" value={name} onChange={(e) => setName(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenDept(false)}>Cancel</Button>
          <Button variant="contained" onClick={createDept}>Save</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!openSub} onClose={() => setOpenSub(null)}>
        <DialogTitle>New Sub-department</DialogTitle>
        <DialogContent>
          <TextField fullWidth label="Name" margin="dense" value={subName} onChange={(e) => setSubName(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenSub(null)}>Cancel</Button>
          <Button variant="contained" onClick={createSub}>Save</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
