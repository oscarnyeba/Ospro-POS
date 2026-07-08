import { Link, Outlet, useLocation } from 'react-router-dom';
import { Box, Tab, Tabs, Typography } from '@mui/material';

const tabs = [
  { label: 'Sales', path: '/reports/sales' },
  { label: 'Profit', path: '/reports/profit' },
  { label: 'Inventory', path: '/reports/inventory' },
  { label: 'Transfers', path: '/reports/transfers' },
  { label: 'Suppliers', path: '/reports/suppliers' },
  { label: 'Activity', path: '/reports/activity' },
];

export function ReportsLayout() {
  const location = useLocation();
  const current =
    tabs.find((t) => location.pathname.startsWith(t.path))?.path ?? '/reports/sales';

  return (
    <Box>
      <Typography variant="h5" gutterBottom>
        Reports & Analytics
      </Typography>
      <Tabs
        value={current}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
      >
        {tabs.map((tab) => (
          <Tab key={tab.path} label={tab.label} value={tab.path} component={Link} to={tab.path} />
        ))}
      </Tabs>
      <Outlet />
    </Box>
  );
}
