import { useAuth } from '../../context/AuthContext';
import SupportCenter from './SupportCenter';
import DeveloperSupportDashboard from './DeveloperSupportDashboard';

const PANEL_BY_ROLE = {
  ADMIN: 'admin',
  SUPER_ADMIN: 'super-admin',
  OWNER: 'owner',
};

/**
 * Opens the support desk for the signed-in role (the server scopes every list and action again; this only picks
 * which role endpoints the page calls). Users and employees get their own requests.
 */
export default function SupportDeskRoute({ legacyHref }) {
  const auth = useAuth();
  const role = String(auth?.accountType || auth?.user?.accountType || 'USER').toUpperCase();
  if (role === 'DEVELOPER') return <DeveloperSupportDashboard legacyHref={legacyHref} />;
  const panel = PANEL_BY_ROLE[role] || 'requester';
  return <SupportCenter panel={panel} legacyHref={panel === 'requester' || panel === 'admin' ? undefined : legacyHref} />;
}
