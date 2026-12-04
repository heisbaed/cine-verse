import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
export default function AccountGate({ children }: { children: React.ReactNode }) {
  const { user, authLoading } = useAuth();
  const location = useLocation();
  if (['/account', '/download', '/dashboard'].includes(location.pathname)) return children;
  if (authLoading) return <p role="status" className="p-10 text-center">Loading your account…</p>;
  if (!user || user.isAnonymous) return <Navigate replace to={'/account?returnTo=' + encodeURIComponent(location.pathname + location.search)} />;
  return children;
}
