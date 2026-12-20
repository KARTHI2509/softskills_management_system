import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { UserRole } from '../shared/api/types';
import { useAuth } from '../features/auth/context/AuthContext';
import { getDashboardRouteForRole } from '../features/auth/services/authService';
import { PageSkeleton } from '../shared/components/Skeleton';

export function ProtectedRoute({
  allowedRoles,
  children
}: {
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}) {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return <PageSkeleton />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDashboardRouteForRole(user.role)} replace />;
  }

  return <>{children}</>;
}
