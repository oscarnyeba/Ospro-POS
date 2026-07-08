import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import BackupIcon from '@mui/icons-material/Backup';
import RestoreIcon from '@mui/icons-material/Restore';
import DeleteIcon from '@mui/icons-material/Delete';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';

type Backup = { filename: string; size: number; createdAt: string };

export function BackupSettingsPage() {
  const { token } = useAppSelector((s) => s.auth);
  const [backups, setBackups] = useState<Backup[]>([]);
  const [info, setInfo] = useState<{ backupDir: string; autoBackupEnabled: boolean } | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    apiRequest<{ backups: Backup[] }>('/api/system/backups', { token }).then((r) =>
      setBackups(r.backups)
    );
    apiRequest<{ backupDir: string; autoBackupEnabled: boolean }>('/api/system/info', { token }).then(
      setInfo
    );
  };

  useEffect(() => {
    load();
  }, [token]);

  const createBackup = async () => {
    setError('');
    setMessage('');
    try {
      await apiRequest('/api/system/backups', { method: 'POST', token });
      setMessage('Backup created successfully');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup failed');
    }
  };

  const restore = async (filename: string) => {
    if (
      !confirm(
        `Restore database from "${filename}"? This will overwrite current data. The app should be restarted after restore.`
      )
    ) {
      return;
    }
    setError('');
    try {
      await apiRequest('/api/system/backups/restore', {
        method: 'POST',
        token,
        body: JSON.stringify({ filename }),
      });
      setMessage('Restore completed. Please restart OSPRO SOLUTIONS.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed');
    }
  };

  const remove = async (filename: string) => {
    if (!confirm(`Delete backup ${filename}?`)) return;
    await apiRequest(`/api/system/backups/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
      token,
    });
    load();
  };

  const formatSize = (n: number) => {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <Box>
      <Typography variant="h5" gutterBottom>
        Database Backup & Restore
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Requires PostgreSQL client tools (pg_dump / psql) on the server machine.
      </Typography>

      {info && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Backup folder: {info.backupDir}
          {info.autoBackupEnabled && ' — Automatic daily backup is enabled.'}
        </Alert>
      )}
      {message && <Alert severity="success" sx={{ mb: 2 }}>{message}</Alert>}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Button variant="contained" startIcon={<BackupIcon />} onClick={createBackup} sx={{ mb: 3 }}>
        Create Backup Now
      </Button>

      <Paper elevation={0} sx={{ border: '1px solid', borderColor: 'divider' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>File</TableCell>
              <TableCell>Size</TableCell>
              <TableCell>Created</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {backups.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4}>
                  <Typography color="text.secondary" align="center" py={2}>
                    No backups yet
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              backups.map((b) => (
                <TableRow key={b.filename} hover>
                  <TableCell>{b.filename}</TableCell>
                  <TableCell>{formatSize(b.size)}</TableCell>
                  <TableCell>{new Date(b.createdAt).toLocaleString()}</TableCell>
                  <TableCell align="right">
                    <Button
                      size="small"
                      startIcon={<RestoreIcon />}
                      onClick={() => restore(b.filename)}
                    >
                      Restore
                    </Button>
                    <Button
                      size="small"
                      color="error"
                      startIcon={<DeleteIcon />}
                      onClick={() => remove(b.filename)}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Paper>
    </Box>
  );
}
