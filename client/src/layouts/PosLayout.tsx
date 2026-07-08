import { Link, Outlet, useLocation } from 'react-router-dom';
import { Box, Tab, Tabs, Typography } from '@mui/material';

const tabs = [
  { label: 'Register', path: '/pos' },
  { label: 'Shift', path: '/pos/shift' },
  { label: 'Sales History', path: '/pos/sales' },
  { label: 'Returns', path: '/pos/returns' },
];

export function PosLayout() {
  const location = useLocation();
  const current =
    tabs.find((t) =>
      t.path === '/pos' ? location.pathname === '/pos' : location.pathname.startsWith(t.path)
    )?.path ?? '/pos';

  return (
    <Box>
      <Typography variant="h5" gutterBottom>
        Point of Sale
      </Typography>
      <Tabs value={current} variant="scrollable" sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        {tabs.map((tab) => (
          <Tab key={tab.path} label={tab.label} value={tab.path} component={Link} to={tab.path} />
        ))}
      </Tabs>
      <Outlet />
    </Box>
  );
}
