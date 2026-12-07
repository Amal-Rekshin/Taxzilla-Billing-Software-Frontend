import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import PurchaseRequiredScreen from './PurchaseRequiredScreen';

const BILLING_ALLOWED_PATHS = [
  '/plans',
  '/super-admin/plans',
  '/super-admin/subscription/billing',
  '/account-security',
  '/login',
  '/setup',
  '/setup-password',
];

/**
 * Enforces PURCHASE_REQUIRED (BILLING_ONLY) gating while keeping billing & account security accessible.
 */
export default function SubscriptionAccessGuard({ children }) {
  const { user, isDeveloper, isOwner, isPurchaseRequired, refreshSubscriptionStatus, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (isDeveloper || isOwner || !isPurchaseRequired) {
    return children;
  }

  const path = location.pathname || '';
  const isBillingAllowed = BILLING_ALLOWED_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
  if (isBillingAllowed) {
    return children;
  }

  return (
    <PurchaseRequiredScreen
      user={user}
      onOpenFullBilling={() => navigate('/super-admin/plans')}
      onActivated={async () => {
        await refreshSubscriptionStatus?.();
        navigate('/super-admin/dashboard', { replace: true });
      }}
      onLogout={logout}
    />
  );
}
