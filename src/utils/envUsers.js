import { env } from '../config/env';

/**
 * Backend User Accounts configured via Environment Variables (VITE_*)
 * Strictly limited to Developer and Owner accounts.
 */

// Passwords are never read here: the browser has no business knowing any account's password.
const pick = (value, fallback = '') => (value !== undefined && value !== null && value !== '' ? value : fallback);

export const BACKEND_ENV_USERS = {
  developer: {
    key: 'developer',
    role: 'Developer',
    name: 'Platform Developer',
    email: pick(env.developerEmail, 'alice@example.com'),
    password: '',
    accountType: 'DEVELOPER',
    roleId: 'ROLE_DEVELOPER',
    description: 'Engineering Portal',
    color: 'bg-slate-900 border-slate-700 text-slate-100 hover:bg-slate-800',
    badge: 'bg-slate-800 text-slate-200',
    isDeveloperPortal: true,
  },
  owner: {
    key: 'owner',
    role: 'Platform Owner',
    name: 'Platform Owner',
    email: pick(env.ownerEmail, 'bob@example.com'),
    password: '',
    accountType: 'OWNER',
    roleId: 'ROLE_OWNER',
    description: 'Super Admin',
    color: 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100',
    badge: 'bg-amber-100 text-amber-800',
  },
  superadmin: {
    key: 'superadmin',
    role: 'Platform Super Admin',
    name: 'Platform Super Admin',
    email: pick(env.superAdminEmail, 'alice@example.com'),
    password: '',
    accountType: 'SUPERADMIN',
    roleId: 'ROLE_SUPERADMIN',
    description: 'Super Admin Portal',
    color: 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100',
    badge: 'bg-red-100 text-red-800',
  },
  admin: {
    key: 'admin',
    role: 'Platform Admin',
    name: 'Platform Admin',
    email: pick(env.adminEmail, 'bob@example.com'),
    password: '',
    accountType: 'ADMIN',
    roleId: 'ROLE_ADMIN',
    description: 'Admin Portal',
    color: 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100',
    badge: 'bg-blue-100 text-blue-800',
  },
  staff: {
    key: 'staff',
    role: 'Platform Staff',
    name: 'Platform Staff',
    email: pick(env.staffEmail, 'xxxx@example.com'),
    password: '',
    accountType: 'STAFF',
    roleId: 'ROLE_STAFF',
    description: 'Staff Portal',
    color: 'bg-green-50 border-green-200 text-green-700 hover:bg-green-100',
    badge: 'bg-green-100 text-green-800',
  },
};

/**
 * Returns the single active application user for quick login fill
 */
export const getBackendEnvUsersList = () => [
  BACKEND_ENV_USERS.owner,
];

export const getAllTierUsersList = () => [
  BACKEND_ENV_USERS.owner,
];

export const getOwnerEmail = () => BACKEND_ENV_USERS.owner.email;
export const getDeveloperEmail = () => BACKEND_ENV_USERS.developer.email;
export const getAdminEmail = () => BACKEND_ENV_USERS.admin.email;
export const getSuperAdminEmail = () => BACKEND_ENV_USERS.superadmin.email;
export const getStaffEmail = () => BACKEND_ENV_USERS.staff.email;

export const isAdminEmail = (email) => {
  if (!email) return false;
  const configured = env.adminEmail.toLowerCase();
  if (!configured) return false;
  return String(email).trim().toLowerCase() === configured;
};

export const isSuperAdminEmail = (email) => {
  if (!email) return false;
  const configured = env.superAdminEmail.toLowerCase();
  if (!configured) return false;
  return String(email).trim().toLowerCase() === configured;
};

export default BACKEND_ENV_USERS;
