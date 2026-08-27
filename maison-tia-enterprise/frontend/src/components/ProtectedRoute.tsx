import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { middleware } from '@/middleware';

interface ProtectedRouteProps {
  children: React.ReactNode;
  fallbackPath?: string;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  fallbackPath = '/login',
}) => {
  const location = useLocation();
  const check = middleware(location.pathname);

  if (!check.allowed) {
    return <Navigate to={check.redirectTo || fallbackPath} state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
