// Labels and badge styles for the hierarchical support desk (shared by every role's panel).

export const STATUS_META = {
  OPEN: { label: 'Open', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  ASSIGNED: { label: 'Assigned', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  IN_PROGRESS: { label: 'In Progress', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  WAITING_FOR_USER: { label: 'Waiting for User', badge: 'bg-purple-50 text-purple-700 border-purple-200' },
  WAITING_FOR_ADMIN: { label: 'Waiting for Admin', badge: 'bg-sky-50 text-sky-700 border-sky-200' },
  ESCALATED: { label: 'Escalated', badge: 'bg-orange-50 text-orange-700 border-orange-200' },
  WAITING_FOR_OWNER: { label: 'Waiting for Owner', badge: 'bg-orange-50 text-orange-700 border-orange-200' },
  WAITING_FOR_DEVELOPER: { label: 'Waiting for Developer', badge: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200' },
  RESOLVED: { label: 'Resolved', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CLOSED: { label: 'Closed', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
  REOPENED: { label: 'Reopened', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  REJECTED: { label: 'Rejected', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export const PRIORITY_META = {
  LOW: { label: 'Low', badge: 'bg-slate-100 text-slate-700 border-slate-200' },
  MEDIUM: { label: 'Medium', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  HIGH: { label: 'High', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  CRITICAL: { label: 'Critical', badge: 'bg-rose-50 text-rose-700 border-rose-200 font-semibold' },
};

export const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export const LEVEL_LABEL = {
  ADMIN: 'Admin',
  SUPER_ADMIN: 'Super Admin',
  OWNER: 'Owner',
  DEVELOPER: 'Developer',
};

export const ROLE_LABEL = {
  USER: 'User',
  ADMIN: 'Admin',
  SUPER_ADMIN: 'Super Admin',
  OWNER: 'Owner',
  DEVELOPER: 'Developer',
  SYSTEM: 'System',
};

/** Queue tabs per panel. `mine` lists the caller's own requests (raised up the hierarchy). */
export const PANEL_TABS = {
  requester: [
    { id: 'open', label: 'Open' },
    { id: 'resolved', label: 'Resolved & Closed' },
    { id: 'all', label: 'All' },
  ],
  admin: [
    { id: 'incoming', label: 'Incoming User Requests' },
    { id: 'assigned', label: 'Assigned to Me' },
    { id: 'in_progress', label: 'In Progress' },
    { id: 'escalated', label: 'Escalated to Super Admin' },
    { id: 'resolved', label: 'Resolved' },
    { id: 'all', label: 'All' },
    { id: 'mine', label: 'My Requests' },
  ],
  'super-admin': [
    { id: 'incoming', label: 'Incoming Admin Escalations' },
    { id: 'assigned', label: 'Assigned to Me' },
    { id: 'in_progress', label: 'In Progress' },
    { id: 'escalated', label: 'Pending Owner' },
    { id: 'stranded', label: 'Needs a Handler' },
    { id: 'resolved', label: 'Resolved' },
    { id: 'all', label: 'All' },
    { id: 'mine', label: 'My Requests' },
  ],
  owner: [
    { id: 'incoming', label: 'Incoming Super Admin Escalations' },
    { id: 'approvals', label: 'Approval / Rejection' },
    { id: 'assigned', label: 'Assigned to Me' },
    { id: 'escalated', label: 'Technical Escalations' },
    { id: 'stranded', label: 'Needs a Handler' },
    { id: 'resolved', label: 'Resolved' },
    { id: 'all', label: 'All' },
    { id: 'mine', label: 'My Requests' },
  ],
  developer: [
    { id: 'all', label: 'All Requests' },
    { id: 'incoming', label: 'Developer Queue' },
    { id: 'assigned', label: 'Assigned to Me' },
    { id: 'open', label: 'Open' },
    { id: 'stranded', label: 'Needs a Handler' },
    { id: 'resolved', label: 'Resolved' },
  ],
};

export const PANEL_TITLE = {
  requester: 'Support',
  admin: 'Support Desk',
  'super-admin': 'Support Desk',
  owner: 'Support Desk',
  developer: 'Global Support',
};

export const TIMELINE_LABEL = {
  CREATED: 'Request raised',
  ASSIGNED: 'Assigned',
  ESCALATED: 'Escalated',
  STATUS_CHANGED: 'Status changed',
  PRIORITY_CHANGED: 'Priority changed',
  REPLIED: 'Reply',
  INTERNAL_NOTE_ADDED: 'Internal note',
  DEVELOPER_NOTE_ADDED: 'Developer note',
  REOPENED: 'Reopened',
  APPROVED: 'Approved by Owner',
  REJECTED: 'Rejected by Owner',
  ROUTED_TO_FALLBACK: 'Routed by fallback',
  REASSIGNED_INACTIVE_HANDLER: 'Handed over (previous handler inactive)',
  SLA_WARNING: 'SLA deadline approaching',
  SLA_BREACHED: 'SLA breached',
  DEVELOPER_VIEWED: 'Opened by Developer (audited)',
};

export function fmtDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function fmtSize(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Server validation / conflict messages are shown as written; anything else uses the app's friendly message. */
export function errorText(err, fallback = 'Something went wrong. Please try again.') {
  if (err?.status && err.status < 500 && err?.data?.message) return err.data.message;
  return err?.message || fallback;
}
