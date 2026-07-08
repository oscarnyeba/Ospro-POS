import { createTheme } from '@mui/material/styles';

export const colors = {
  primary: '#1E3A8A',
  secondary: '#14B8A6',
  warning: '#F59E0B',
  danger: '#DC2626',
  background: '#F8FAFC',
  card: '#FFFFFF',
};

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: colors.primary, dark: '#172554', light: '#3B5CB8' },
    secondary: { main: colors.secondary },
    warning: { main: colors.warning },
    error: { main: colors.danger },
    background: { default: colors.background, paper: colors.card },
    success: { main: colors.secondary },
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    h4: { fontWeight: 600 },
    h5: { fontWeight: 600 },
    h6: { fontWeight: 600 },
  },
  shape: { borderRadius: 8 },
  components: {
    MuiButton: {
      styleOverrides: {
        root: { textTransform: 'none', fontWeight: 600 },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: { backgroundColor: colors.primary },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: { backgroundColor: colors.primary, color: '#fff' },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          '&.Mui-selected': {
            backgroundColor: 'rgba(255,255,255,0.15)',
            '&:hover': { backgroundColor: 'rgba(255,255,255,0.2)' },
          },
          '&:hover': { backgroundColor: 'rgba(255,255,255,0.08)' },
        },
      },
    },
    MuiListItemIcon: {
      styleOverrides: { root: { color: 'inherit', minWidth: 40 } },
    },
  },
});
