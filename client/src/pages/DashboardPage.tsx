import { useEffect, useState } from 'react';
import { Grid, Typography, Alert, Box } from '@mui/material';
import AttachMoneyIcon from '@mui/icons-material/AttachMoney';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import { StatCard } from '@/components/StatCard';
import { useAppSelector } from '@/hooks/redux';
import { apiRequest } from '@/api/client';
import { colors } from '@/theme';
import { formatAmount } from '@/utils/currency';

type StoreDashboard = {
  storeId: string;
  storeName: string;
  currentStockValue: number;
  dailySales: number;
  monthlySales: number;
  lowStockCount: number;
};

export function DashboardPage() {
  const { user, token } = useAppSelector((s) => s.auth);
  const { currencySymbol } = useAppSelector((s) => s.settings.settings);
  const [metrics, setMetrics] = useState<StoreDashboard | null>(null);

  useEffect(() => {
    const storeId = user?.stores[0]?.id;
    if (!storeId || !token) return;

    apiRequest<{ dashboard: StoreDashboard }>(`/api/stores/${storeId}/dashboard`, { token })
      .then((res) => setMetrics(res.dashboard))
      .catch(() => setMetrics(null));
  }, [user, token]);

  const storeName = user?.stores[0]?.name ?? 'All Stores';

  return (
    <Box>
      <Typography variant="h5" gutterBottom>
        Welcome, {user?.fullName}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        {storeName} — Business overview
      </Typography>

      {metrics && metrics.lowStockCount > 0 && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          {metrics.lowStockCount} item(s) need reordering. Check Inventory → Alerts.
        </Alert>
      )}

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            title="Today's Sales"
            value={metrics ? formatAmount(metrics.dailySales, currencySymbol) : '—'}
            icon={<AttachMoneyIcon fontSize="large" />}
            color={colors.secondary}
            subtitle="Completed sales today"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            title="Monthly Sales"
            value={metrics ? formatAmount(metrics.monthlySales, currencySymbol) : '—'}
            icon={<TrendingUpIcon fontSize="large" />}
            color={colors.primary}
            subtitle="This month"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            title="Inventory Value"
            value={metrics ? formatAmount(metrics.currentStockValue, currencySymbol) : '—'}
            icon={<Inventory2Icon fontSize="large" />}
            subtitle="Cost value at store"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <StatCard
            title="Low Stock Items"
            value={metrics?.lowStockCount ?? 0}
            icon={<WarningAmberIcon fontSize="large" />}
            color={colors.warning}
            subtitle="Reorder alerts"
          />
        </Grid>
      </Grid>
    </Box>
  );
}
