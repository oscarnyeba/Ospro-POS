import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  Grid,
  IconButton,
  InputLabel,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import DeleteIcon from '@mui/icons-material/Delete';
import PaymentIcon from '@mui/icons-material/Payment';
import { useAppSelector } from '@/hooks/redux';
import { formatAmount } from '@/utils/currency';
import { apiRequest, ApiError } from '@/api/client';
import { StoreSelect } from '@/components/StoreSelect';
import { ReceiptView, type ReceiptData } from '@/components/ReceiptView';
import { colors } from '@/theme';

type LookupItem = {
  variantId: string;
  productName: string;
  variantLabel: string;
  sku: string;
  unitPrice: number;
  availableStock: number;
  canSell: boolean;
};

type CartLine = LookupItem & {
  quantity: number;
  discountAmount: number;
};

type Shift = {
  id: string;
  openingFloat: number | string;
  salesTotal: number | string;
  cashSales: number | string;
  cashier: { fullName: string };
  store: { name: string; code: string };
};

const PAYMENT_METHODS = ['CASH', 'MOBILE_MONEY', 'BANK_TRANSFER', 'CARD'] as const;

export function PosRegisterPage() {
  const { token, user } = useAppSelector((s) => s.auth);
  const { currencySymbol } = useAppSelector((s) => s.settings.settings);
  const [storeId, setStoreId] = useState('');
  const [shift, setShift] = useState<Shift | null>(null);
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<LookupItem[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [saleDiscount, setSaleDiscount] = useState('0');
  const [error, setError] = useState('');
  const [openShiftDialog, setOpenShiftDialog] = useState(false);
  const [openingFloat, setOpeningFloat] = useState('100');
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<(typeof PAYMENT_METHODS)[number]>('CASH');
  const [amountTendered, setAmountTendered] = useState('');
  const [completedSale, setCompletedSale] = useState<ReceiptData | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const loadShift = useCallback(() => {
    if (!storeId || !token) return;
    apiRequest<{ shift: Shift | null }>(`/api/pos/shifts/current?storeId=${storeId}`, { token })
      .then((r) => setShift(r.shift))
      .catch(() => setShift(null));
  }, [storeId, token]);

  useEffect(() => {
    loadShift();
  }, [loadShift]);

  useEffect(() => {
    searchRef.current?.focus();
  }, [shift]);

  const subtotal = cart.reduce(
    (s, l) => s + l.quantity * l.unitPrice - l.discountAmount,
    0
  );
  const discount = Number(saleDiscount) || 0;
  const afterDiscount = Math.max(0, subtotal - discount);
  const taxRate = 0.1;
  const tax = Math.round(afterDiscount * taxRate * 100) / 100;
  const total = Math.round((afterDiscount + tax) * 100) / 100;

  const doSearch = async (q: string) => {
    if (!q.trim() || !storeId) return;
    try {
      const res = await apiRequest<{ items: LookupItem[] }>(
        `/api/pos/lookup?storeId=${storeId}&q=${encodeURIComponent(q)}`,
        { token }
      );
      setSearchResults(res.items);
      if (res.items.length === 1 && res.items[0].canSell) {
        addToCart(res.items[0]);
        setSearch('');
        setSearchResults([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    }
  };

  const addToCart = (item: LookupItem) => {
    if (!item.canSell) {
      setError(`Insufficient stock for ${item.productName}`);
      return;
    }
    setError('');
    setCart((prev) => {
      const existing = prev.find((l) => l.variantId === item.variantId);
      if (existing) {
        if (existing.quantity + 1 > item.availableStock) {
          setError(`Only ${item.availableStock} in stock`);
          return prev;
        }
        return prev.map((l) =>
          l.variantId === item.variantId ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [...prev, { ...item, quantity: 1, discountAmount: 0 }];
    });
    setSearch('');
    setSearchResults([]);
    searchRef.current?.focus();
  };

  const openShift = async () => {
    const res = await apiRequest<{ shift: Shift }>('/api/pos/shifts/open', {
      method: 'POST',
      token,
      body: JSON.stringify({ storeId, openingFloat: Number(openingFloat) }),
    });
    setShift(res.shift);
    setOpenShiftDialog(false);
  };

  const completeSale = async () => {
    if (!shift) return;
    const tendered = Number(amountTendered) || total;
    if (paymentMethod === 'CASH' && tendered < total) {
      setError('Insufficient cash tendered');
      return;
    }

    try {
      setError('');
      const res = await apiRequest<{ sale: ReceiptData }>('/api/pos/sales', {
        method: 'POST',
        token,
        body: JSON.stringify({
          storeId,
          shiftId: shift.id,
          discountAmount: discount,
          lines: cart.map((l) => ({
            variantId: l.variantId,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            discountAmount: l.discountAmount,
          })),
          payments: [{ method: paymentMethod, amount: total }],
        }),
      });
      setCart([]);
      setSaleDiscount('0');
      setPaymentOpen(false);
      setCompletedSale(res.sale);
      loadShift();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sale failed');
    }
  };

  if (!storeId) {
    return (
      <Box sx={{ maxWidth: 320 }}>
        <StoreSelect value={storeId} onChange={setStoreId} />
        <Alert severity="info" sx={{ mt: 2 }}>
          Select a store to open the register.
        </Alert>
      </Box>
    );
  }

  if (!shift) {
    return (
      <Box>
        <StoreSelect value={storeId} onChange={setStoreId} />
        <Alert severity="warning" sx={{ mt: 2, mb: 2 }}>
          Open a cashier shift before processing sales. Cashier: {user?.fullName}
        </Alert>
        <Button variant="contained" onClick={() => setOpenShiftDialog(true)}>
          Open Shift
        </Button>
        <Dialog open={openShiftDialog} onClose={() => setOpenShiftDialog(false)}>
          <DialogTitle>Open Cashier Shift</DialogTitle>
          <DialogContent>
            <TextField
              fullWidth
              label={`Opening Float (${currencySymbol})`}
              type="number"
              margin="dense"
              value={openingFloat}
              onChange={(e) => setOpeningFloat(e.target.value)}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpenShiftDialog(false)}>Cancel</Button>
            <Button variant="contained" onClick={openShift}>
              Open Shift
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 2, alignItems: 'center' }}>
        <Box sx={{ minWidth: 180 }}>
          <StoreSelect value={storeId} onChange={setStoreId} />
        </Box>
        <Chip label={`Shift open — ${user?.fullName}`} color="success" />
        <Chip label={`Sales: ${formatAmount(shift.salesTotal, currencySymbol)}`} />
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider' }}>
            <CardContent>
              <TextField
                inputRef={searchRef}
                fullWidth
                label="Scan barcode or search product"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') doSearch(search);
                }}
                placeholder="SKU, barcode, or product name"
              />
              {searchResults.length > 0 && (
                <List dense sx={{ mt: 1, maxHeight: 200, overflow: 'auto' }}>
                  {searchResults.map((item) => (
                    <ListItem
                      key={item.variantId}
                      secondaryAction={
                        <Button
                          size="small"
                          disabled={!item.canSell}
                          onClick={() => addToCart(item)}
                        >
                          Add
                        </Button>
                      }
                    >
                      <ListItemText
                        primary={item.productName}
                        secondary={`${item.variantLabel} · Stock: ${item.availableStock} · ${formatAmount(item.unitPrice, currencySymbol)}`}
                      />
                    </ListItem>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, md: 5 }}>
          <Card elevation={0} sx={{ border: '1px solid', borderColor: 'divider' }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Cart ({cart.length})
              </Typography>
              {cart.length === 0 ? (
                <Typography color="text.secondary">No items yet</Typography>
              ) : (
                <List dense>
                  {cart.map((line) => (
                    <ListItem
                      key={line.variantId}
                      sx={{ px: 0 }}
                      secondaryAction={
                        <IconButton
                          edge="end"
                          onClick={() =>
                            setCart((c) => c.filter((l) => l.variantId !== line.variantId))
                          }
                        >
                          <DeleteIcon />
                        </IconButton>
                      }
                    >
                      <Box sx={{ flex: 1 }}>
                        <Typography variant="body2" fontWeight={600}>
                          {line.productName}
                        </Typography>
                        <Typography variant="caption">{line.variantLabel}</Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
                          <IconButton
                            size="small"
                            onClick={() =>
                              setCart((c) =>
                                c.map((l) =>
                                  l.variantId === line.variantId && l.quantity > 1
                                    ? { ...l, quantity: l.quantity - 1 }
                                    : l
                                )
                              )
                            }
                          >
                            <RemoveIcon fontSize="small" />
                          </IconButton>
                          <Typography>{line.quantity}</Typography>
                          <IconButton
                            size="small"
                            disabled={line.quantity >= line.availableStock}
                            onClick={() =>
                              setCart((c) =>
                                c.map((l) =>
                                  l.variantId === line.variantId
                                    ? { ...l, quantity: l.quantity + 1 }
                                    : l
                                )
                              )
                            }
                          >
                            <AddIcon fontSize="small" />
                          </IconButton>
                          <Typography sx={{ ml: 'auto' }}>
                            {formatAmount(line.quantity * line.unitPrice, currencySymbol)}
                          </Typography>
                        </Box>
                      </Box>
                    </ListItem>
                  ))}
                </List>
              )}
              <Divider sx={{ my: 2 }} />
              <TextField
                fullWidth
                size="small"
                label={`Sale discount (${currencySymbol})`}
                type="number"
                value={saleDiscount}
                onChange={(e) => setSaleDiscount(e.target.value)}
                sx={{ mb: 1 }}
              />
              <Typography variant="body2">Subtotal: {formatAmount(subtotal, currencySymbol)}</Typography>
              <Typography variant="body2">Tax (10%): {formatAmount(tax, currencySymbol)}</Typography>
              <Typography variant="h5" fontWeight={700} color="primary.main" sx={{ mt: 1 }}>
                Total: {formatAmount(total, currencySymbol)}
              </Typography>
              <Button
                fullWidth
                variant="contained"
                size="large"
                startIcon={<PaymentIcon />}
                disabled={cart.length === 0}
                sx={{ mt: 2, bgcolor: colors.secondary, '&:hover': { bgcolor: '#0f9e8f' } }}
                onClick={() => {
                  setAmountTendered(String(total));
                  setPaymentOpen(true);
                }}
              >
                Pay
              </Button>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Dialog open={paymentOpen} onClose={() => setPaymentOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Payment</DialogTitle>
        <DialogContent>
          <Typography variant="h5" gutterBottom>
            {formatAmount(total, currencySymbol)}
          </Typography>
          <FormControl fullWidth margin="dense">
            <InputLabel>Method</InputLabel>
            <Select
              value={paymentMethod}
              label="Method"
              onChange={(e) =>
                setPaymentMethod(e.target.value as (typeof PAYMENT_METHODS)[number])
              }
            >
              {PAYMENT_METHODS.map((m) => (
                <MenuItem key={m} value={m}>
                  {m.replace('_', ' ')}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          {paymentMethod === 'CASH' && (
            <TextField
              fullWidth
              margin="dense"
              label="Amount tendered"
              type="number"
              value={amountTendered}
              onChange={(e) => setAmountTendered(e.target.value)}
            />
          )}
          {paymentMethod === 'CASH' && Number(amountTendered) >= total && (
            <Typography color="secondary.main">
              Change: {formatAmount(Number(amountTendered) - total, currencySymbol)}
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPaymentOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={completeSale}>
            Complete Sale
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={!!completedSale}
        onClose={() => setCompletedSale(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Sale Complete</DialogTitle>
        <DialogContent>
          {completedSale && (
            <ReceiptView
              sale={completedSale}
              token={token}
              onClose={() => setCompletedSale(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </Box>
  );
}
