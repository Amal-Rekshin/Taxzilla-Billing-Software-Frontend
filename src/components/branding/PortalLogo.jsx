import { useState } from 'react';
import defaultFullLogo from '../../assets/Taxzilla_logo.jpg';
import defaultCompactLogo from '../../assets/logo_croped.jpg';
import { usePortalBranding } from '../../features/branding/PortalBrandingContext';

/**
 * The portal logo: the signed-in account's Super Admin logo, else the default Taxzilla logo.
 *
 * - While the account's branding loads, an empty box of the same size is shown (no flash of the default or of a
 *   previous account's logo).
 * - A logo that fails to load falls back to the default Taxzilla logo, never to a broken image.
 * - `variant="compact"` is the square default mark for the collapsed sidebar (a custom logo is fitted into the box).
 */
export default function PortalLogo({ variant = 'full', className = '', alt = 'Logo' }) {
  const { status, logoSrc, source } = usePortalBranding();
  const [failedSrc, setFailedSrc] = useState(null);
  const fallback = variant === 'compact' ? defaultCompactLogo : defaultFullLogo;

  if (status === 'loading') {
    return <span className={`inline-block ${className}`} data-testid="portal-logo" data-state="loading" aria-hidden="true" />;
  }

  const custom = logoSrc && failedSrc !== logoSrc ? logoSrc : null;
  return (
    <img
      src={custom || fallback}
      alt={custom ? alt : 'Taxzilla'}
      onError={() => {
        if (custom) setFailedSrc(custom);
      }}
      draggable={false}
      className={className}
      data-testid="portal-logo"
      data-state={custom ? 'custom' : 'default'}
      data-source={custom ? source : 'DEFAULT'}
    />
  );
}
