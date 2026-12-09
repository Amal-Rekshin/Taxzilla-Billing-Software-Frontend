import { markUserActivity } from './idleSession';
import { isAdminEmail } from './envUsers';

/**
 * After a successful sign-in: remembers which welcome the next screen shows (per account type), marks the user active,
 * and returns the account type's home route. Shared by the full app and the lean login entry (item 12).
 */
export function recordLoginAndResolveHome(loggedInUser) {
  const isDeveloper = loggedInUser?.accountType === 'DEVELOPER' || loggedInUser?.role === 'ROLE_DEVELOPER';
  const isOwner = loggedInUser?.accountType === 'OWNER' || loggedInUser?.role === 'ROLE_OWNER';
  const isSuperAdmin = !isDeveloper && !isOwner && (loggedInUser?.accountType === 'SUPER_ADMIN' || loggedInUser?.role === 'ROLE_SUPER_ADMIN' || loggedInUser?.roleName === 'SUPER_ADMIN');
  const isAdmin = !isDeveloper && !isOwner && !isSuperAdmin && (loggedInUser?.roleId === 'ROLE_ADMIN' || loggedInUser?.role === 'Admin' || loggedInUser?.accountType === 'ADMIN' || isAdminEmail(loggedInUser?.email));

  if (isDeveloper) {
    sessionStorage.setItem('taxzilla_just_logged_in_developer', 'true');
  } else if (isOwner) {
    sessionStorage.setItem('taxzilla_just_logged_in_owner', 'true');
  } else if (isSuperAdmin) {
    sessionStorage.setItem('taxzilla_just_logged_in_superadmin', 'true');
  } else if (isAdmin) {
    sessionStorage.setItem('taxzilla_just_logged_in_admin', 'true');
  } else {
    sessionStorage.setItem('taxzilla_just_logged_in', 'true');
  }

  markUserActivity();

  if (isDeveloper) return '/developer/dashboard';
  if (isOwner) return '/owner/dashboard';
  if (isSuperAdmin) return '/super-admin/dashboard';
  if (isAdmin) return '/admin-console';
  return '/home';
}
