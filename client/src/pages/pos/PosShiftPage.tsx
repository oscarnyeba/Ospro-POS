import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  TextField,
  Typography,
} from '@mui/material';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';
import { StoreSelect } from '@/components/StoreSelect';
import { colors } from '@/theme';
import { formatAmount } from '@/utils/currency';

type Shift = {
  id: string;
  status: string;
  openingFloat: number | string;
  closingFloat?: number | string | null;
  salesTotal: number | string;
  cashSales: number | string;
  expectedCash?: number | string | null;
  cashVariance?: number | string | null;
  openedAt: string;
  closedAt?: string | null;
  store: { name: string; code: string };
};

export function PosShiftPage() {
  const { token, user } = useAppSelector((s) => s.auth);
  const { currencySymbol } = useAppSelector((s) => s.settings.settings);
  const [storeId, setStoreId] = useState('');
  const [shift, setShift] = useState<Shift | null>(null);
  const [history, setHistory] = useState<Shift[]>([]);
  const [closeOpen, setCloseOpen] = useState(false);
  const [closingFloat, setClosingFloat] = useState('');

  const load = () => {
    if (!storeId || !token) return;
    apiRequest<{ shift: Shift | null }>(`/api/pos/shifts/current?storeId=${storeId}`, { token }).then(
      (r) => {
        setShift(r.shift);
        if (r.shift) {
          const expected =
            Number(r.shift.openingFloat) + Number(r.shift.cashSales);
          setClosingFloat(String(expected));
        }
      }
    );
    apiRequest<{ shifts: Shift[] }>(`/api/pos/shifts?storeId=${storeId}`, { token }).then((r) =>
      setHistory(r.shifts)
    );
  };

  useEffect(() => {
    load();
  }, [storeId, token]);

  const closeShift = async () => {
    if (!shift) return;
    await apiRequest(`/api/pos/shifts/${shift.id}/close`, {
      method: 'POST',
      token,
      body: JSON.stringify({ closingFloat: Number(closingFloat) }),
    });
    setCloseOpen(false);
    load();
  };

  const expectedCash = shift
    ? Number(shift.openingFloat) + Number(shift.cashSales)
    : 0;
  const variance =
    shift && closingFloat
      ? Number(closingFloat) - expectedCash
      : null;

  return (
    <Box>
      <Box sx={{ maxWidth: 280, mb: 2 }}>
        <StoreSelect value={storeId} onChange={setStoreId} />
      </Box>

      {!shift ? (
        <Alert severity="info">No open shift. Open one from the Register tab.</Alert>
      ) : (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider' }}>
              <CardContent>
                <Typography variant="body2" color="text.secondary">
                  Cashier
                </Typography>
                <Typography fontWeight={600}>{user?.fullName}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider' }}>
              <CardContent>
                <Typography variant="body2" color="text.secondary">
                  Opening Float
                </Typography>
                <Typography fontWeight={600}>
                  {formatAmount(shift.openingFloat, currencySymbol)}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider' }}>
              <CardContent>
                <Typography variant="body2" color="text.secondary">
                  Sales Total
                </Typography>
                <Typography fontWeight={600} color={colors.secondary}>
                  {formatAmount(shift.salesTotal, currencySymbol)}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider' }}>
              <CardContent>
                <Typography variant="body2" color="text.secondary">
                  Expected Cash
                </Typography>
                <Typography fontWeight={600}>{formatAmount(expectedCash, currencySymbol)}</Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12 }}>
            <Button variant="contained" color="error" onClick={() => setCloseOpen(true)}>
              Close Shift
            </Button>
          </Grid>
        </Grid>
      )}

      <Typography variant="h6" gutterBottom>
        Shift History
      </Typography>
      {history.map((s) => (
        <Card key={s.id} elevation={0} sx={{ mb: 1, border: '1px solid', borderColor: 'divider' }}>
          <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <Typography variant="body2">
                {new Date(s.openedAt).toLocaleString()} — {s.status}
              </Typography>
              <Typography variant="body2">
                Sales: {formatAmount(s.salesTotal, currencySymbol)}
                {s.cashVariance != null && (
                  <Typography
                    component="span"
                    color={Number(s.cashVariance) !== 0 ? 'error.main' : 'success.main'}
                    sx={{ ml: 1 }}
                  >
                    Variance: {formatAmount(s.cashVariance, currencySymbol)}
                  </Typography>
                )}
              </Typography>
            </Box>
          </CardContent>
        </Card>
      ))}

      <Dialog open={closeOpen} onClose={() => setCloseOpen(false)}>
        <DialogTitle>Close Shift</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            Expected cash in drawer: {formatAmount(expectedCash, currencySymbol)}
          </Typography>
          <TextField
            fullWidth
            label={`Actual closing cash (${currencySymbol})`}
            type="number"
            value={closingFloat}
            onChange={(e) => setClosingFloat(e.target.value)}
          />
          {variance != null && (
            <Typography
              sx={{ mt: 1 }}
              color={variance !== 0 ? 'error.main' : 'success.main'}
            >
              Variance: {formatAmount(variance, currencySymbol)}
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCloseOpen(false)}>Cancel</Button>
          <Button variant="contained" color="error" onClick={closeShift}>
            Close Shift
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
