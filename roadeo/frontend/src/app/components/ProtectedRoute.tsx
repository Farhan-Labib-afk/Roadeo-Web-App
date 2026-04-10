import { Navigate, useLocation } from 'react-router';
import type { ReactNode } from 'react';
import { useAuth } from '../context/authShared';
import type { UserRole } from '../types';

type Props = {
  children: ReactNode;
  /** If set, only users with this role can access the route */
  requiredRole?: UserRole;
};

function roleDashboard(role: string): string {
  if (role === 'renter') return '/renter/dashboard';
  if (role === 'admin') return '/admin/dashboard';
  return '/rentee/dashboard';
}

/**
 * Wraps routes that require authentication. Redirects unauthenticated
 * users to /login, and users with the wrong role to their own dashboard.
 */
export function ProtectedRoute({ children, requiredRole }: Props) {
  const { user, isAuthenticated, isAuthReady } = useAuth();
  const location = useLocation();

  if (!isAuthReady) {
    return null;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requiredRole && user.role !== requiredRole) {
    return <Navigate to={roleDashboard(user.role)} replace />;
  }

  return <>{children}</>;
}

/**
 * Wraps auth pages (login/register). Redirects already-authenticated
 * users to their dashboard so they don't see the login form again.
 */
export function GuestRoute({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isAuthReady } = useAuth();

  if (!isAuthReady) {
    return null;
  }

  if (isAuthenticated && user) {
    return <Navigate to={roleDashboard(user.role)} replace />;
  }

  return <>{children}</>;
}

/** Pre-built guard wrappers for use in route definitions */
export function RenterGuard({ children }: { children: ReactNode }) {
  return <ProtectedRoute requiredRole="renter">{children}</ProtectedRoute>;
}

export function RenteeGuard({ children }: { children: ReactNode }) {
  return <ProtectedRoute requiredRole="rentee">{children}</ProtectedRoute>;
}

export function AuthGuard({ children }: { children: ReactNode }) {
  return <ProtectedRoute>{children}</ProtectedRoute>;
}

export function AdminGuard({ children }: { children: ReactNode }) {
  return <ProtectedRoute requiredRole="admin">{children}</ProtectedRoute>;
}
