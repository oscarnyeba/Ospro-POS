import { Navigate, Outlet } from 'react-router-dom';
import { useAppSelector } from '@/hooks/redux';

export function ProtectedRoute() {
  const { token, user, status } = useAppSelector((s) => s.auth);

  if (!token) return <Navigate to="/login" replace />;
  if (!user && status !== 'loading') return <Navigate to="/login" replace />;

  return <Outlet />;
}
