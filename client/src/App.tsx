import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider, CssBaseline } from '@mui/material';
import { theme } from '@/theme';
import { useAppDispatch, useAppSelector } from '@/hooks/redux';
import { fetchMe } from '@/store/authSlice';
import { fetchSettings } from '@/store/settingsSlice';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/layouts/AppLayout';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { UsersPage } from '@/pages/UsersPage';
import { StoresPage } from '@/pages/StoresPage';
import { RolesPage } from '@/pages/RolesPage';
import { AuditLogsPage } from '@/pages/AuditLogsPage';
import { ChangePasswordPage } from '@/pages/ChangePasswordPage';
import { InventoryLayout } from '@/layouts/InventoryLayout';
import { ProductsPage } from '@/pages/inventory/ProductsPage';
import { DepartmentsPage } from '@/pages/inventory/DepartmentsPage';
import { SuppliersPage } from '@/pages/inventory/SuppliersPage';
import { PurchaseOrdersPage } from '@/pages/inventory/PurchaseOrdersPage';
import { TransfersPage } from '@/pages/inventory/TransfersPage';
import { StockCountsPage } from '@/pages/inventory/StockCountsPage';
import { AdjustmentsPage } from '@/pages/inventory/AdjustmentsPage';
import { AlertsPage } from '@/pages/inventory/AlertsPage';
import { PosLayout } from '@/layouts/PosLayout';
import { PosRegisterPage } from '@/pages/pos/PosRegisterPage';
import { PosShiftPage } from '@/pages/pos/PosShiftPage';
import { PosSalesPage } from '@/pages/pos/PosSalesPage';
import { PosReturnsPage } from '@/pages/pos/PosReturnsPage';
import { ReportsLayout } from '@/layouts/ReportsLayout';
import { SalesReportPage } from '@/pages/reports/SalesReportPage';
import { ProfitReportPage } from '@/pages/reports/ProfitReportPage';
import { InventoryReportPage } from '@/pages/reports/InventoryReportPage';
import { TransfersReportPage } from '@/pages/reports/TransfersReportPage';
import { SuppliersReportPage } from '@/pages/reports/SuppliersReportPage';
import { ActivityReportPage } from '@/pages/reports/ActivityReportPage';
import { SettingsPage } from '@/pages/settings/SettingsPage';

function AppBootstrap() {
  const dispatch = useAppDispatch();
  const { token, user } = useAppSelector((s) => s.auth);

  useEffect(() => {
    dispatch(fetchSettings());
    if (token && !user) {
      dispatch(fetchMe());
    }
  }, [token, user, dispatch]);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="stores" element={<StoresPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="roles" element={<RolesPage />} />
          <Route path="audit-logs" element={<AuditLogsPage />} />
          <Route path="inventory" element={<InventoryLayout />}>
            <Route index element={<ProductsPage />} />
            <Route path="products" element={<ProductsPage />} />
            <Route path="departments" element={<DepartmentsPage />} />
            <Route path="suppliers" element={<SuppliersPage />} />
            <Route path="purchase-orders" element={<PurchaseOrdersPage />} />
            <Route path="transfers" element={<TransfersPage />} />
            <Route path="stock-counts" element={<StockCountsPage />} />
            <Route path="adjustments" element={<AdjustmentsPage />} />
            <Route path="alerts" element={<AlertsPage />} />
          </Route>
          <Route path="pos" element={<PosLayout />}>
            <Route index element={<PosRegisterPage />} />
            <Route path="shift" element={<PosShiftPage />} />
            <Route path="sales" element={<PosSalesPage />} />
            <Route path="returns" element={<PosReturnsPage />} />
          </Route>
          <Route path="reports" element={<ReportsLayout />}>
            <Route index element={<SalesReportPage />} />
            <Route path="sales" element={<SalesReportPage />} />
            <Route path="profit" element={<ProfitReportPage />} />
            <Route path="inventory" element={<InventoryReportPage />} />
            <Route path="transfers" element={<TransfersReportPage />} />
            <Route path="suppliers" element={<SuppliersReportPage />} />
            <Route path="activity" element={<ActivityReportPage />} />
          </Route>
          <Route path="settings" element={<SettingsPage />} />
          <Route path="change-password" element={<ChangePasswordPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <BrowserRouter>
        <AppBootstrap />
      </BrowserRouter>
    </ThemeProvider>
  );
}
