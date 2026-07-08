import { Link, Outlet, useLocation } from 'react-router-dom';
import { Box, Tab, Tabs, Typography } from '@mui/material';

const tabs = [
  { label: 'Products', path: '/inventory/products' },
  { label: 'Departments', path: '/inventory/departments' },
  { label: 'Suppliers', path: '/inventory/suppliers' },
  { label: 'Purchase Orders', path: '/inventory/purchase-orders' },
  { label: 'Transfers', path: '/inventory/transfers' },
  { label: 'Stock Count', path: '/inventory/stock-counts' },
  { label: 'Adjustments', path: '/inventory/adjustments' },
  { label: 'Alerts', path: '/inventory/alerts' },
];

export function InventoryLayout() {
  const location = useLocation();
  const current =
    tabs.find((t) => location.pathname.startsWith(t.path))?.path ?? '/inventory/products';

  return (
    <Box>
      <Typography variant="h5" gutterBottom>
        Inventory Management
      </Typography>
      <Tabs
        value={current}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ mb: 3, borderBottom: 1, borderColor: 'divider' }}
      >
        {tabs.map((tab) => (
          <Tab key={tab.path} label={tab.label} value={tab.path} component={Link} to={tab.path} />
        ))}
      </Tabs>
      <Outlet />
    </Box>
  );
}
