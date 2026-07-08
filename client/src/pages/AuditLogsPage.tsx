import { useEffect, useState } from 'react';
import {
  Box,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  Chip,
} from '@mui/material';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';
import type { AuditLog } from '@/types';

export function AuditLogsPage() {
  const { token } = useAppSelector((s) => s.auth);
  const [logs, setLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    apiRequest<{ logs: AuditLog[] }>('/api/audit-logs?limit=50', { token })
      .then((r) => setLogs(r.logs))
      .catch(console.error);
  }, [token]);

  return (
    <Box>
      <Typography variant="h5" gutterBottom>
        Audit Logs
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Critical actions are recorded with user, activity, and timestamps.
      </Typography>

      <Table sx={{ bgcolor: 'background.paper', borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
        <TableHead>
          <TableRow>
            <TableCell>Date</TableCell>
            <TableCell>User</TableCell>
            <TableCell>Action</TableCell>
            <TableCell>Entity</TableCell>
            <TableCell>Store</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {logs.map((log) => (
            <TableRow key={log.id} hover>
              <TableCell>{new Date(log.createdAt).toLocaleString()}</TableCell>
              <TableCell>{log.user?.fullName ?? '—'}</TableCell>
              <TableCell>
                <Chip label={log.action} size="small" />
              </TableCell>
              <TableCell>
                {log.entityType}
                {log.entityId ? ` #${log.entityId.slice(-6)}` : ''}
              </TableCell>
              <TableCell>{log.store?.code ?? '—'}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}
