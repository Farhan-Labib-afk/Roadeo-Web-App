import { Navigate, useLocation } from 'react-router';
import type { ReactNode } from 'react';
import { useAuth } from '../context/authShared';
import type { UserRole } from '../types';

type Props = {
  children: ReactNode;
  /** If set, only users with this role can access the route */
  requiredRole?: UserRole;
};

/**
 * Wraps routes that require authentication. Redirects unauthenticated
 * users to /login, and users with the wrong role to their own dashboard.
 */
export function ProtectedRoute({ children, requiredRole }: Props) {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requiredRole && user.role !== requiredRole) {
    const home = user.role === 'renter' ? '/renter/dashboard' : '/rentee/dashboard';
    return <Navigate to={home} replace />;
  }

  return <>{children}</>;
}

/**
 * Wraps auth pages (login/register). Redirects already-authenticated
 * users to their dashboard so they don't see the login form again.
 */
export function GuestRoute({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();

  if (isAuthenticated && user) {
    const home = user.role === 'renter' ? '/renter/dashboard' : '/rentee/dashboard';
    return <Navigate to={home} replace />;
  }

  return <>{children}</>;
}
