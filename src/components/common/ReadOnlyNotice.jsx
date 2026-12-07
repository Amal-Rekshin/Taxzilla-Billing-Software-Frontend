import { ArrowRight, Lock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

/**
 * useSubscriptionReadOnly Hook
 * Returns read-only state, tooltip, and an action guard for mutation operations.
 */
export function useSubscriptionReadOnly() {
  const auth = useAuth();
  const isReadOnly = Boolean(auth?.isPlanExpired || auth?.isReadOnlyMode);
  const readOnlyTooltip = "Your current plan does not allow editing. Please choose a plan to continue using all features.";

  const isSuperAdmin = Boolean(
    auth?.isSuperAdmin ||
    auth?.accountType === 'SUPER_ADMIN' ||
    auth?.user?.accountType === 'SUPER_ADMIN'
  );

  const renewRoute = isSuperAdmin ? '/super-admin/plans' : '/plans';

  const guardWriteAction = (actionFn, customMessage) => {
    if (isReadOnly) {
      const msg = customMessage || readOnlyTooltip;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('taxzilla:show_read_only_alert', {
            detail: { message: msg },
          })
        );
      }
      return false;
    }
    if (typeof actionFn === 'function') {
      return actionFn();
    }
    return true;
  };

  return {
    isReadOnly,
    readOnlyTooltip,
    renewRoute,
    guardWriteAction,
  };
}

/**
 * ModuleReadOnlyBanner
 * Compact notification shown at the top of module views when plan is expired:
 * "Access temporarily limited: Your current plan does not allow editing. Please choose a plan to continue using all features."
 */
export function ModuleReadOnlyBanner({ className = '' }) {
  const navigate = useNavigate();
  const { isReadOnly, renewRoute } = useSubscriptionReadOnly();

  if (!isReadOnly) return null;

  return (
    <div
      role="alert"
      data-testid="module-read-only-banner"
      className={`bg-amber-50/95 border-b border-amber-200/90 px-4 py-2 flex items-center justify-between text-xs text-amber-900 shadow-2xs shrink-0 z-20 ${className}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        <span className="truncate">
          <strong className="font-bold">Access temporarily limited:</strong>{' '}
          Your current plan does not allow editing. Please choose a plan to continue using all features.
        </span>
      </div>
      <button
        type="button"
        onClick={() => navigate(renewRoute)}
        className="ml-3 shrink-0 inline-flex items-center gap-1 font-bold text-[#753C8D] hover:text-[#5e2e73] hover:underline cursor-pointer text-xs"
      >
        <span>Choose Plan</span>
        <ArrowRight className="w-3 h-3" />
      </button>
    </div>
  );
}

/**
 * RestrictedButton
 * Reusable wrapper for write action buttons (Add, Edit, Delete, Save, etc.).
 * When isReadOnly is true, the button is disabled, styled as disabled,
 * shows the required tooltip, and prevents onClick execution.
 */
export function RestrictedButton({
  children,
  onClick,
  disabled,
  title,
  className = '',
  customMessage,
  ...restProps
}) {
  const { isReadOnly, readOnlyTooltip, guardWriteAction } = useSubscriptionReadOnly();

  const isEffectivelyDisabled = Boolean(disabled || isReadOnly);
  const effectiveTitle = isReadOnly ? (customMessage || readOnlyTooltip) : title;

  const handleClick = (e) => {
    if (isReadOnly) {
      e.preventDefault();
      e.stopPropagation();
      guardWriteAction(null, customMessage);
      return;
    }
    if (typeof onClick === 'function') {
      onClick(e);
    }
  };

  return (
    <button
      {...restProps}
      type={restProps.type || 'button'}
      disabled={isEffectivelyDisabled}
      title={effectiveTitle}
      onClick={handleClick}
      className={`${className} ${
        isReadOnly
          ? 'opacity-50 cursor-not-allowed hover:opacity-50 pointer-events-auto filter grayscale-[25%]'
          : ''
      }`}
    >
      {children}
    </button>
  );
}

export default ModuleReadOnlyBanner;
