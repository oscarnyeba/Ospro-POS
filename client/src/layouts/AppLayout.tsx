import { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  AppBar,
  Box,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  Avatar,
  Menu,
  MenuItem,
  Divider,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import DashboardIcon from '@mui/icons-material/Dashboard';
import StoreIcon from '@mui/icons-material/Store';
import PeopleIcon from '@mui/icons-material/People';
import SecurityIcon from '@mui/icons-material/Security';
import HistoryIcon from '@mui/icons-material/History';
import InventoryIcon from '@mui/icons-material/Inventory';
import PointOfSaleIcon from '@mui/icons-material/PointOfSale';
import AssessmentIcon from '@mui/icons-material/Assessment';
import SettingsIcon from '@mui/icons-material/Settings';
import logoImg from '@/assets/logo.png';
import { useAppDispatch, useAppSelector } from '@/hooks/redux';
import { logout, hasPermission } from '@/store/authSlice';

const DRAWER_WIDTH = 260;

type NavItem = {
  label: string;
  path: string;
  icon: React.ReactNode;
  permission?: string;
  disabled?: boolean;
  phase?: string;
};

const navItems: NavItem[] = [
  { label: 'Dashboard', path: '/', icon: <DashboardIcon /> },
  { label: 'Stores', path: '/stores', icon: <StoreIcon /> },
  { label: 'Users', path: '/users', icon: <PeopleIcon />, permission: 'users.manage' },
  { label: 'Roles', path: '/roles', icon: <SecurityIcon /> },
  { label: 'Audit Logs', path: '/audit-logs', icon: <HistoryIcon />, permission: 'audit.view' },
  { label: 'Inventory', path: '/inventory/products', icon: <InventoryIcon /> },
  { label: 'Point of Sale', path: '/pos', icon: <PointOfSaleIcon /> },
  { label: 'Reports', path: '/reports/sales', icon: <AssessmentIcon />, permission: 'reports.view' },
  {
    label: 'Settings',
    path: '/settings',
    icon: <SettingsIcon />,
  },
];

export function AppLayout() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const appName = useAppSelector((s) => s.settings.settings.appName);

  const visibleNav = navItems.filter(
    (item) => !item.permission || hasPermission(user, item.permission)
  );

  const drawer = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Toolbar
        sx={{
          px: 2,
          minHeight: '116px !important',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Box
          component="img"
          src={logoImg}
          alt="OSPRO SOLUTIONS"
          sx={{ height: 96, maxWidth: 210, width: 'auto', objectFit: 'contain' }}
        />
      </Toolbar>
      <Divider sx={{ borderColor: 'rgba(255,255,255,0.12)' }} />
      <List sx={{ flex: 1, px: 1, py: 2 }}>
        {visibleNav.map((item) => (
          <ListItemButton
            key={item.path}
            selected={
              item.path === '/inventory/products'
                ? location.pathname.startsWith('/inventory')
                : item.path === '/pos'
                  ? location.pathname.startsWith('/pos')
                  : item.path === '/reports/sales'
                    ? location.pathname.startsWith('/reports')
                    : location.pathname === item.path
            }
            disabled={item.disabled}
            onClick={() => {
              if (!item.disabled) {
                navigate(item.path);
                setMobileOpen(false);
              }
            }}
            sx={{ borderRadius: 1, mb: 0.5 }}
          >
            <ListItemIcon>{item.icon}</ListItemIcon>
            <ListItemText
              primary={item.label}
              secondary={item.phase}
              secondaryTypographyProps={{ sx: { color: 'rgba(255,255,255,0.5)', fontSize: 11 } }}
            />
          </ListItemButton>
        ))}
      </List>
      <Box sx={{ p: 2, opacity: 0.7 }}>
        <Typography variant="caption">v2.1.0</Typography>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar
        position="fixed"
        sx={{
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          ml: { md: `${DRAWER_WIDTH}px` },
          bgcolor: 'background.paper',
          color: 'text.primary',
          boxShadow: 'none',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Toolbar>
          {isMobile && (
            <IconButton edge="start" onClick={() => setMobileOpen(true)} sx={{ mr: 2 }}>
              <MenuIcon />
            </IconButton>
          )}
          <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 600 }}>
            {navItems.find((n) => n.path === location.pathname)?.label ?? appName}
          </Typography>
          <Box
            sx={{ display: 'flex', alignItems: 'center', gap: 1, cursor: 'pointer' }}
            onClick={(e) => setAnchorEl(e.currentTarget)}
          >
            <Box sx={{ textAlign: 'right', display: { xs: 'none', sm: 'block' } }}>
              <Typography variant="body2" fontWeight={600}>
                {user?.fullName}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {user?.role.name}
              </Typography>
            </Box>
            <Avatar sx={{ bgcolor: 'primary.main', width: 36, height: 36 }}>
              {user?.fullName?.charAt(0) ?? 'U'}
            </Avatar>
          </Box>
          <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={() => setAnchorEl(null)}>
            <MenuItem
              onClick={() => {
                setAnchorEl(null);
                navigate('/change-password');
              }}
            >
              Change Password
            </MenuItem>
            <MenuItem
              onClick={() => {
                dispatch(logout());
                navigate('/login');
              }}
            >
              Logout
            </MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
        <Drawer
          variant={isMobile ? 'temporary' : 'permanent'}
          open={isMobile ? mobileOpen : true}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            '& .MuiDrawer-paper': {
              width: DRAWER_WIDTH,
              boxSizing: 'border-box',
            },
          }}
        >
          {drawer}
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 3,
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          mt: 8,
          bgcolor: 'background.default',
          minHeight: '100vh',
        }}
      >
        <Outlet />
      </Box>
    </Box>
  );
}
