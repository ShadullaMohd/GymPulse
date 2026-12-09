import type React from 'react';
import { Navigate } from 'react-router-dom';
import type { GymFeatureKey } from '@fitledger/shared';
import { useAuth } from '@/contexts/AuthContext';

export function RequireFeature({
  feature,
  children,
}: {
  feature: GymFeatureKey;
  children: React.ReactNode;
}) {
  const { gym } = useAuth();
  if (!gym?.enabledFeatures?.[feature]) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}
