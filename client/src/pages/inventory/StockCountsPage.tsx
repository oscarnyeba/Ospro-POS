import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';
import { StoreSelect } from '@/components/StoreSelect';

type StockCount = {
  id: string;
  status: string;
  store: { name: string; code: string };
  _count?: { lines: number };
};

type CountDetail = {
  id: string;
  status: string;
  lines: {
    id: string;
    expectedQuantity: number;
    countedQuantity: number | null;
    difference: number | null;
    variant: { sku: string; product: { name: string }; color?: string; size?: string };
  }[];
};

export function StockCountsPage() {
  const { token } = useAppSelector((s) => s.auth);
  const [storeId, setStoreId] = useState('');
  const [counts, setCounts] = useState<StockCount[]>([]);
  const [active, setActive] = useState<CountDetail | null>(null);
  const [counts_input, setCountsInput] = useState<Record<string, string>>({});

  const load = () =>
    apiRequest<{ stockCounts: StockCount[] }>(
      storeId ? `/api/stock-counts?storeId=${storeId}` : '/api/stock-counts',
      { token }
    ).then((r) => setCounts(r.stockCounts));

  useEffect(() => {
    load().catch(console.error);
  }, [token, storeId]);

  const startCount = async () => {
    const res = await apiRequest<{ stockCount: CountDetail }>('/api/stock-counts', {
      method: 'POST',
      token,
      body: JSON.stringify({ storeId }),
    });
    setActive(res.stockCount);
    load();
  };

  const openCount = async (id: string) => {
    const res = await apiRequest<{ stockCount: CountDetail }>(`/api/stock-counts/${id}`, { token });
    setActive(res.stockCount);
    const inputs: Record<string, string> = {};
    res.stockCount.lines.forEach((l) => {
      if (l.countedQuantity != null) inputs[l.id] = String(l.countedQuantity);
    });
    setCountsInput(inputs);
  };

  const saveLines = async () => {
    if (!active) return;
    const lines = Object.entries(counts_input).map(([lineId, countedQuantity]) => ({
      lineId,
      countedQuantity: Number(countedQuantity),
    }));
    await apiRequest(`/api/stock-counts/${active.id}/lines`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ lines }),
    });
    openCount(active.id);
  };

  const complete = async () => {
    if (!active) return;
    await apiRequest(`/api/stock-counts/${active.id}/complete`, {
      method: 'POST',
      token,
      body: JSON.stringify({ applyAdjustments: true }),
    });
    setActive(null);
    load();
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
        <Box sx={{ minWidth: 200 }}>
          <StoreSelect value={storeId} onChange={setStoreId} />
        </Box>
        <Button variant="contained" startIcon={<PlayArrowIcon />} disabled={!storeId} onClick={startCount}>
          Start Stock Count
        </Button>
      </Box>

      <Table sx={{ bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', mb: 3 }}>
        <TableHead>
          <TableRow>
            <TableCell>Store</TableCell>
            <TableCell>Status</TableCell>
            <TableCell>Lines</TableCell>
            <TableCell align="right">Actions</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {counts.map((c) => (
            <TableRow key={c.id} hover>
              <TableCell>{c.store.code}</TableCell>
              <TableCell>
                <Chip label={c.status} size="small" color={c.status === 'COMPLETED' ? 'success' : 'warning'} />
              </TableCell>
              <TableCell>{c._count?.lines ?? 0}</TableCell>
              <TableCell align="right">
                {c.status === 'IN_PROGRESS' && (
                  <Button size="small" onClick={() => openCount(c.id)}>Continue</Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={!!active} onClose={() => setActive(null)} maxWidth="md" fullWidth>
        <DialogTitle>Stock Count — {active?.status}</DialogTitle>
        <DialogContent>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Product</TableCell>
                <TableCell>SKU</TableCell>
                <TableCell align="right">Expected</TableCell>
                <TableCell align="right">Counted</TableCell>
                <TableCell align="right">Difference</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {active?.lines.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>{l.variant.product.name}</TableCell>
                  <TableCell>{l.variant.sku}</TableCell>
                  <TableCell align="right">{l.expectedQuantity}</TableCell>
                  <TableCell align="right">
                    {active.status === 'IN_PROGRESS' ? (
                      <TextField
                        size="small"
                        type="number"
                        sx={{ width: 80 }}
                        value={counts_input[l.id] ?? ''}
                        onChange={(e) =>
                          setCountsInput({ ...counts_input, [l.id]: e.target.value })
                        }
                      />
                    ) : (
                      l.countedQuantity
                    )}
                  </TableCell>
                  <TableCell align="right">
                    {l.difference != null && (
                      <Typography color={l.difference !== 0 ? 'error' : 'inherit'}>
                        {l.difference}
                      </Typography>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setActive(null)}>Close</Button>
          {active?.status === 'IN_PROGRESS' && (
            <>
              <Button onClick={saveLines}>Save Counts</Button>
              <Button variant="contained" color="success" onClick={complete}>
                Complete & Apply
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>
    </Box>
  );
}
