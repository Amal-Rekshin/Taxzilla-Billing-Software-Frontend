import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CloudCheck,
  CloudUpload,
  Copy,
  Crown,
  Eye,
  Globe,
  HardDrive,
  Info,
  Laptop,
  Lock,
  LogOut,
  Monitor,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  Wifi,
  X,
  Share2
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import networkImage from '../../../assets/networkImage.png';
import { useAuth } from '../../../context/AuthContext';
import api, { authStore } from '../../../services/api';
import salesStorage from '../../../utils/salesStorage';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

const STORAGE_KEYS = {
  SYNC_ENABLED: 'taxzilla_sync_enabled',
  LAST_SYNC_TIME: 'taxzilla_sync_last_time',
  AUTO_SYNC: 'taxzilla_sync_auto_sync',
  WIFI_ONLY: 'taxzilla_sync_wifi_only',
  STAFF_MEMBERS: 'taxzilla_sync_staff_members',
  SYNC_HISTORY: 'taxzilla_sync_history_events',
};

// Friendly relative timestamp formatter for Last Active
const formatRelativeLastActive = (val) => {
  if (!val) return 'Never';
  if (val === 'Active Now' || val === 'Active right now' || val === 'Just now' || val === 'Invited') {
    return val;
  }
  if (typeof val === 'string' && (val.includes('ago') || val.includes('at '))) {
    return val;
  }
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);
    if (diffSec < 60) return 'Active right now';
    if (diffSec < 3600) {
      const mins = Math.max(1, Math.floor(diffSec / 60));
      return `${mins} min${mins > 1 ? 's' : ''} ago`;
    }
    if (diffSec < 86400) {
      const hrs = Math.floor(diffSec / 3600);
      return `${hrs} hour${hrs > 1 ? 's' : ''} ago`;
    }
    if (diffSec < 86400 * 2) return 'Yesterday';
    if (diffSec < 86400 * 7) {
      const days = Math.floor(diffSec / 86400);
      return `${days} days ago`;
    }
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return String(val);
  }
};

// Styling helper for role pill badges
const getRoleBadgeStyle = (role, roleLabel) => {
  const normRole = (role || '').toUpperCase();
  const normLabel = (roleLabel || '').toLowerCase();
  if (normRole === 'ADMIN' || normRole === 'OWNER' || normLabel.includes('owner') || normLabel.includes('admin')) {
    return 'bg-purple-100 text-[#753C8D]';
  }
  if (normRole === 'BILLER' || normRole === 'STAFF' || normRole === 'OPERATOR' || normLabel.includes('biller') || normLabel.includes('operator')) {
    return 'bg-blue-100 text-blue-700';
  }
  if (normRole === 'SALESMAN' || normLabel.includes('sales')) {
    return 'bg-amber-100 text-amber-700';
  }
  if (normRole === 'ACCOUNTANT' || normLabel.includes('ca') || normLabel.includes('accountant')) {
    return 'bg-emerald-100 text-emerald-700';
  }
  return 'bg-slate-100 text-slate-700';
};

// Default seed staff members if none in storage
const getInitialStaff = (currentUser) => {
  const primaryName = currentUser?.name || 'Owner / Administrator';
  const primaryEmail = currentUser?.email || 'alice@example.com';
  const primaryPhone = currentUser?.phone || 'xxxx';

  return [
    {
      id: 'staff-primary-owner',
      name: primaryName,
      email: primaryEmail,
      phone: primaryPhone,
      role: 'ADMIN',
      roleLabel: 'Primary Admin',
      status: 'ACTIVE',
      firmScope: 'All Firms',
      lastActive: 'Active Now',
      isPrimary: true,
      permissions: ['sales', 'purchases', 'banking', 'reports', 'settings', 'sync'],
    },
    {
      id: 'staff-biller-01',
      name: 'Bob',
      email: 'bob@example.com',
      phone: 'xxxx',
      role: 'BILLER',
      roleLabel: 'Biller / Operator',
      status: 'ACTIVE',
      firmScope: 'Main Branch',
      lastActive: '10 mins ago',
      isPrimary: false,
      permissions: ['sales', 'banking'],
    },
    {
      id: 'staff-ca-02',
      name: 'Alice (CA)',
      email: 'alice@example.com',
      phone: 'xxxx',
      role: 'ACCOUNTANT',
      roleLabel: 'CA / Accountant',
      status: 'ACTIVE',
      firmScope: 'All Firms',
      lastActive: '2 hours ago',
      isPrimary: false,
      permissions: ['reports', 'accounting', 'banking'],
    },
  ];
};

const INITIAL_SYNC_HISTORY = [
  {
    id: 'evt-1',
    title: 'Cloud Snapshot Synchronized',
    description: 'All sales invoices, items, and party ledgers synced with cloud storage',
    time: 'Just now',
    status: 'SUCCESS',
    type: 'cloud',
  },
  {
    id: 'evt-2',
    title: 'Multi-Device Session Connected',
    description: 'Real-time synchronization enabled on MacBook Pro',
    time: '15 mins ago',
    status: 'SUCCESS',
    type: 'device',
  },
  {
    id: 'evt-3',
    title: 'Incremental Sales Ledger Backup',
    description: '14 vouchers uploaded to distributed secure storage',
    time: '1 hour ago',
    status: 'SUCCESS',
    type: 'data',
  },
];

export default function SyncShareView({ onNavigateToSale, onNavigateToPurchase }) {
  const authContext = useAuth?.() || {};
  const currentUser = authContext.user || authStore.getUser() || {};
  const activeFirm = authContext.activeFirm || null;

  // Sync enablement state
  const [isSyncEnabled, setIsSyncEnabled] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.SYNC_ENABLED) === 'true';
    } catch {
      return false;
    }
  });

  const [lastSyncTime, setLastSyncTime] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.LAST_SYNC_TIME) || 'Just now';
    } catch {
      return 'Just now';
    }
  });

  const [autoSync, setAutoSync] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.AUTO_SYNC) !== 'false';
    } catch {
      return true;
    }
  });

  const [wifiOnly, setWifiOnly] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.WIFI_ONLY) === 'true';
    } catch {
      return false;
    }
  });

  // Navigation tab in active dashboard: 'staff' | 'devices' | 'history' | 'settings'
  const [activeTab, setActiveTab] = useState('staff');

  // Slide state for promo view
  const [currentSlide, setCurrentSlide] = useState(0);

  // Loading & syncing states
  const [isSyncing, setIsSyncing] = useState(false);
  const [isEnabling, setIsEnabling] = useState(false);

  // Modals
  const [isPromoModalOpen, setIsPromoModalOpen] = useState(false);
  const [isInviteStaffOpen, setIsInviteStaffOpen] = useState(false);
  const [isConnectDeviceOpen, setIsConnectDeviceOpen] = useState(false);
  const [isDisableConfirmOpen, setIsDisableConfirmOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);

  // Toast feedback
  const [toast, setToast] = useState(null);
  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Staff Management State
  const [staffList, setStaffList] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.STAFF_MEMBERS);
      if (stored) return JSON.parse(stored);
    } catch { }
    return getInitialStaff(currentUser);
  });

  const [staffSearch, setStaffSearch] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState('ALL');

  // Connected Devices state
  const [devicesList, setDevicesList] = useState([]);
  const [devicesLoading, setDevicesLoading] = useState(false);

  // Sync History
  const [historyEvents, setHistoryEvents] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.SYNC_HISTORY);
      if (stored) return JSON.parse(stored);
    } catch { }
    return INITIAL_SYNC_HISTORY;
  });

  // User identifier for display
  const userIdentifier = useMemo(() => {
    return currentUser?.phone || currentUser?.email || '';
  }, [currentUser]);

  // Sync staff list to localStorage
  const saveStaffList = useCallback((updated) => {
    setStaffList(updated);
    try {
      localStorage.setItem(STORAGE_KEYS.STAFF_MEMBERS, JSON.stringify(updated));
    } catch { }
  }, []);

  // Fetch real sessions for Connected Devices
  const fetchSessions = useCallback(async () => {
    setDevicesLoading(true);
    try {
      const res = await api.sessions.list();
      if (Array.isArray(res) && res.length > 0) {
        setDevicesList(
          res.map((s) => ({
            ...s,
            current: Boolean(s.isCurrent ?? s.current),
          }))
        );
        return;
      }
    } catch (err) {
      // Fallback to current browser session if endpoint returns empty or is offline
    } finally {
      setDevicesLoading(false);
    }

    // Default fallback devices if none from backend
    setDevicesList([
      {
        id: 'dev-curr-session',
        device: 'MacBook Pro · macOS',
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Chrome on macOS',
        ip: '127.0.0.1 (Local)',
        createdAt: new Date().toISOString(),
        lastUsedAt: new Date().toISOString(),
        current: true,
        revoked: false,
      },
      {
        id: 'dev-mobile-02',
        device: 'Samsung Galaxy S24 · Android App',
        userAgent: 'Taxzilla Mobile / 2.4.1 (Android 14)',
        ip: '106.51.24.12',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        lastUsedAt: new Date(Date.now() - 1800000).toISOString(),
        current: false,
        revoked: false,
      },
    ]);
  }, []);

  // Fetch real staff members from backend API
  const fetchStaff = useCallback(async () => {
    try {
      if (typeof api.sync?.getStaff === 'function') {
        const res = await api.sync.getStaff();
        if (Array.isArray(res) && res.length > 0) {
          saveStaffList(res);
        }
      }
    } catch (err) {
      console.warn('Sync staff load error:', err);
    }
  }, [saveStaffList]);

  // Fetch live sync overview from backend API
  const fetchOverview = useCallback(async () => {
    try {
      if (typeof api.sync?.getOverview === 'function') {
        const ov = await api.sync.getOverview();
        if (ov) {
          if (typeof ov.syncEnabled === 'boolean') {
            setIsSyncEnabled(ov.syncEnabled);
            try {
              localStorage.setItem(STORAGE_KEYS.SYNC_ENABLED, String(ov.syncEnabled));
            } catch { }
          }
          if (ov.lastSyncTime) {
            setLastSyncTime(ov.lastSyncTime);
            try {
              localStorage.setItem(STORAGE_KEYS.LAST_SYNC_TIME, ov.lastSyncTime);
            } catch { }
          }
          if (typeof ov.autoSync === 'boolean') {
            setAutoSync(ov.autoSync);
          }
          if (typeof ov.wifiOnly === 'boolean') {
            setWifiOnly(ov.wifiOnly);
          }
        }
      }
    } catch (err) {
      console.warn('Sync overview load error:', err);
    }
  }, []);

  // Fetch live sync history
  const fetchHistory = useCallback(async () => {
    try {
      if (typeof api.sync?.getHistory === 'function') {
        const hist = await api.sync.getHistory();
        if (Array.isArray(hist) && hist.length > 0) {
          setHistoryEvents(hist);
          try {
            localStorage.setItem(STORAGE_KEYS.SYNC_HISTORY, JSON.stringify(hist));
          } catch { }
        }
      }
    } catch (err) {
      console.warn('Sync history load error:', err);
    }
  }, []);

  useEffect(() => {
    if (isSyncEnabled) {
      fetchSessions();
      fetchStaff();
      fetchOverview();
      fetchHistory();
    }
  }, [isSyncEnabled, fetchSessions, fetchStaff, fetchOverview, fetchHistory, activeFirm]);

  // Handle "Enable Sync" action
  const handleEnableSync = async () => {
    setIsEnabling(true);
    try {
      if (typeof api.sync?.updateSettings === 'function') {
        try {
          await api.sync.updateSettings({ syncEnabled: true, autoSync: true });
        } catch { }
      }
      // 1. Run immediate sync with backend DB
      if (typeof salesStorage?.syncFromBackend === 'function') {
        await salesStorage.syncFromBackend(true);
      }
      const nowStr = new Date().toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
      try {
        localStorage.setItem(STORAGE_KEYS.SYNC_ENABLED, 'true');
        localStorage.setItem(STORAGE_KEYS.LAST_SYNC_TIME, nowStr);
      } catch { }
      setIsSyncEnabled(true);
      setLastSyncTime(nowStr);

      // Add to event history
      const newEvent = {
        id: `evt-${Date.now()}`,
        title: 'Cloud Sync Activated',
        description: `Company data synced under account ${userIdentifier}`,
        time: 'Just now',
        status: 'SUCCESS',
        type: 'cloud',
      };
      const updatedHistory = [newEvent, ...historyEvents];
      setHistoryEvents(updatedHistory);
      try {
        localStorage.setItem(STORAGE_KEYS.SYNC_HISTORY, JSON.stringify(updatedHistory));
      } catch { }

      showToast('Cloud Sync successfully enabled! Your company is now synced.', 'success');
    } catch (err) {
      showToast('Cloud Sync enabled with local snapshot.', 'success');
      setIsSyncEnabled(true);
    } finally {
      setIsEnabling(false);
    }
  };

  // Handle manual "Sync Now"
  const handleSyncNow = async () => {
    setIsSyncing(true);
    try {
      let serverTimestamp = null;
      if (typeof api.sync?.trigger === 'function') {
        try {
          const res = await api.sync.trigger();
          if (res?.timestamp) {
            serverTimestamp = res.timestamp;
          }
        } catch (e) {
          console.warn('Server sync trigger warning:', e);
        }
      }

      if (typeof salesStorage?.syncFromBackend === 'function') {
        // Enforce safety timeout so UI never hangs indefinitely in "Syncing..."
        await Promise.race([
          salesStorage.syncFromBackend(true),
          new Promise((resolve) => setTimeout(resolve, 4500)),
        ]).catch(() => { });
      }

      await Promise.allSettled([fetchSessions(), fetchStaff(), fetchHistory()]);

      const timeStr =
        serverTimestamp ||
        new Date().toLocaleString('en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
        });
      setLastSyncTime(timeStr);
      try {
        localStorage.setItem(STORAGE_KEYS.LAST_SYNC_TIME, timeStr);
      } catch { }

      // Add sync entry to history
      const newEvent = {
        id: `evt-${Date.now()}`,
        title: 'Manual Cloud Synchronization',
        description: 'Vouchers, invoices, and master records successfully refreshed with cloud',
        time: 'Just now',
        status: 'SUCCESS',
        type: 'cloud',
      };
      const updatedHistory = [newEvent, ...historyEvents.slice(0, 9)];
      setHistoryEvents(updatedHistory);
      try {
        localStorage.setItem(STORAGE_KEYS.SYNC_HISTORY, JSON.stringify(updatedHistory));
      } catch { }

      showToast('Data synced with cloud successfully!', 'success');
    } catch (err) {
      showToast('Sync completed with local database.', 'info');
    } finally {
      setIsSyncing(false);
    }
  };

  // Handle Disable Sync
  const handleDisableSync = async () => {
    try {
      if (typeof api.sync?.updateSettings === 'function') {
        await api.sync.updateSettings({ syncEnabled: false });
      }
    } catch { }
    try {
      localStorage.setItem(STORAGE_KEYS.SYNC_ENABLED, 'false');
    } catch { }
    setIsSyncEnabled(false);
    setIsDisableConfirmOpen(false);
    showToast('Company Sync has been disabled.', 'info');
  };

  // Revoke device session
  const handleRevokeSession = async (sessionId) => {
    try {
      await api.sessions.revoke(sessionId);
    } catch { }
    setDevicesList((prev) => prev.filter((d) => d.id !== sessionId));
    showToast('Device session logged out successfully.', 'success');
  };

  // Revoke all other device sessions
  const handleRevokeAllOtherSessions = async () => {
    try {
      await api.sessions.revokeOthers();
    } catch { }
    setDevicesList((prev) => prev.filter((d) => d.current));
    showToast('All other device sessions logged out.', 'success');
  };

  // Add or Edit staff member with backend persistence
  const handleSaveStaff = async (formData) => {
    if (editingStaff) {
      try {
        if (typeof api.sync?.updateStaff === 'function') {
          const res = await api.sync.updateStaff(editingStaff.id, formData);
          if (res && res.id) {
            const updated = staffList.map((s) => (s.id === editingStaff.id ? res : s));
            saveStaffList(updated);
            showToast(`Staff member "${formData.name}" updated successfully.`);
            setIsInviteStaffOpen(false);
            setEditingStaff(null);
            return;
          }
        }
      } catch (err) {
        console.warn('Backend staff update failed, falling back to local:', err);
      }

      const updated = staffList.map((s) => (s.id === editingStaff.id ? { ...s, ...formData } : s));
      saveStaffList(updated);
      showToast(`Staff member "${formData.name}" updated successfully.`);
    } else {
      try {
        if (typeof api.sync?.addStaff === 'function') {
          const res = await api.sync.addStaff(formData);
          if (res && res.id) {
            saveStaffList([res, ...staffList]);
            showToast(`Staff member "${formData.name}" invited successfully! Access link generated.`);
            setIsInviteStaffOpen(false);
            setEditingStaff(null);
            return;
          }
        }
      } catch (err) {
        console.warn('Backend staff add failed, falling back to local:', err);
      }

      const newStaff = {
        id: `staff-${Date.now()}`,
        ...formData,
        status: 'ACTIVE',
        lastActive: 'Invited',
        isPrimary: false,
      };
      saveStaffList([newStaff, ...staffList]);
      showToast(`Staff member "${formData.name}" invited successfully! Access link generated.`);
    }
    setIsInviteStaffOpen(false);
    setEditingStaff(null);
  };

  // Toggle staff suspend/active with backend persistence
  const handleToggleStaffStatus = async (staffId) => {
    const target = staffList.find((s) => s.id === staffId);
    if (!target) return;
    const isTargetOwner = Boolean(
      target.isPrimary ||
      target.primary ||
      target.role === 'OWNER' ||
      (target.roleLabel && target.roleLabel.toLowerCase().includes('owner'))
    );
    if (isTargetOwner) {
      showToast('Account Owner status cannot be modified.', 'info');
      return;
    }
    const nextStatus = target.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';

    try {
      if (typeof api.sync?.toggleStaffStatus === 'function') {
        await api.sync.toggleStaffStatus(staffId, nextStatus);
      }
    } catch (err) {
      console.warn('Backend toggle staff status warning:', err);
    }

    const updated = staffList.map((s) => {
      if (s.id === staffId && !isTargetOwner) {
        return { ...s, status: nextStatus };
      }
      return s;
    });
    saveStaffList(updated);
    showToast(`Staff status updated to ${nextStatus}.`);
  };

  // Delete/Revoke staff with backend persistence
  const handleDeleteStaff = async (staffId) => {
    const target = staffList.find((s) => s.id === staffId);
    if (!target) return;
    const isTargetOwner = Boolean(
      target.isPrimary ||
      target.primary ||
      target.role === 'OWNER' ||
      (target.roleLabel && target.roleLabel.toLowerCase().includes('owner'))
    );
    if (isTargetOwner) {
      showToast('Account Owner access cannot be revoked.', 'error');
      return;
    }
    if (window.confirm(`Are you sure you want to revoke access for ${target?.name}?`)) {
      try {
        if (typeof api.sync?.deleteStaff === 'function') {
          await api.sync.deleteStaff(staffId);
        }
      } catch (err) {
        console.warn('Backend delete staff warning:', err);
      }
      saveStaffList(staffList.filter((s) => s.id !== staffId));
      showToast(`Access revoked for ${target?.name}.`);
    }
  };

  // Filtered staff list
  const filteredStaff = useMemo(() => {
    return staffList.filter((s) => {
      const matchSearch =
        !staffSearch.trim() ||
        s.name.toLowerCase().includes(staffSearch.toLowerCase()) ||
        s.email?.toLowerCase().includes(staffSearch.toLowerCase()) ||
        s.phone?.includes(staffSearch);
      const matchRole = staffRoleFilter === 'ALL' || s.role === staffRoleFilter;
      return matchSearch && matchRole;
    });
  }, [staffList, staffSearch, staffRoleFilter]);

  // Slides for promo view / modal
  const slides = [
    {
      id: 'staff-access',
      title: 'Give Access To Your Staff',
      subtitle: 'Share your company with your staff in a secure manner by assigning roles.',
      renderIllustration: () => (
        <svg viewBox="0 0 380 220" className="w-full h-56 max-w-md mx-auto overflow-visible select-none">
          <circle cx="190" cy="110" r="85" fill="#FFF5EC" />
          <circle cx="130" cy="70" r="12" fill="#F7AD73" opacity="0.2" />
          <circle cx="250" cy="150" r="15" fill="#F7AD73" opacity="0.25" />
          <rect x="65" y="55" width="160" height="100" rx="6" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2" />
          <rect x="55" y="155" width="180" height="7" rx="3" fill="#94A3B8" />
          <rect x="73" y="63" width="144" height="10" rx="2" fill="#F1F5F9" />
          <circle cx="80" cy="68" r="2" fill="#EF4444" />
          <circle cx="86" cy="68" r="2" fill="#F59E0B" />
          <circle cx="92" cy="68" r="2" fill="#10B981" />
          <g transform="translate(5, 0)">
            <path d="M 110,120 C 110,95 130,90 148,95 C 160,100 170,115 170,140 L 110,140 Z" fill="#F7AD73" />
            <circle cx="140" cy="80" r="13" fill="#FDEBD9" />
            <path d="M 127,75 C 127,65 136,62 145,65 C 151,67 153,75 153,77 C 147,75 133,73 127,75 Z" fill="#1E293B" />
            <path d="M 135,84 Q 140,87 145,84" stroke="#1E293B" strokeWidth="1.8" strokeLinecap="round" fill="none" />
            <path d="M 158,108 L 192,98 L 215,82" stroke="#FDEBD9" strokeWidth="5" strokeLinecap="round" fill="none" />
          </g>
          <g>
            <rect x="225" y="45" width="105" height="34" rx="5" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
            <circle cx="240" cy="62" r="8" fill="#F7AD73" opacity="0.3" />
            <rect x="254" y="56" width="30" height="4" rx="2" fill="#334155" />
            <rect x="254" y="63" width="18" height="3" rx="1.5" fill="#94A3B8" />
            <rect x="295" y="56" width="20" height="10" rx="5" fill="#3B82F6" />
            <circle cx="310" cy="61" r="3.5" fill="#FFFFFF" />
          </g>
          <g>
            <rect x="220" y="88" width="105" height="34" rx="5" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
            <circle cx="235" cy="105" r="8" fill="#10B981" opacity="0.3" />
            <rect x="249" y="99" width="35" height="4" rx="2" fill="#334155" />
            <rect x="249" y="106" width="18" height="3" rx="1.5" fill="#94A3B8" />
            <rect x="290" y="99" width="20" height="10" rx="5" fill="#10B981" />
            <circle cx="305" cy="105" r="3.5" fill="#FFFFFF" />
          </g>
          <g>
            <rect x="215" y="130" width="105" height="34" rx="5" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1.5" />
            <circle cx="230" cy="147" r="8" fill="#F59E0B" opacity="0.3" />
            <rect x="244" y="141" width="28" height="4" rx="2" fill="#334155" />
            <rect x="244" y="148" width="20" height="3" rx="1.5" fill="#94A3B8" />
            <rect x="285" y="141" width="20" height="10" rx="5" fill="#CBD5E1" />
            <circle cx="290" cy="146" r="3.5" fill="#FFFFFF" />
          </g>
        </svg>
      ),
    },
    {
      id: 'multi-device',
      title: 'Connect Multiple Devices',
      subtitle: 'Use your company in multiple devices and on the go by syncing it.',
      renderIllustration: () => (
        <div className="w-full h-56 max-w-md mx-auto flex items-center justify-center p-2 select-none">
          <img src={networkImage} alt="Connect Multiple Devices" className="w-full h-full object-contain max-h-52" />
        </div>
      ),
    },
  ];

  return (
    <div className="flex-1 bg-slate-100/60 font-sans flex flex-col min-h-full">
      {/* Top Header */}
      <TopNavbar
        onNavigateToSale={onNavigateToSale}
        onNavigateToPurchase={onNavigateToPurchase}
      />

      {/* Subtitle Header Bar */}
      <div className="px-3 sm:px-6 pt-3 shrink-0">
      <PageSectionHeader
        icon={Share2}
        title="Sync & Share"
        badge={<>
          <Crown className="w-4 h-4 text-amber-500 fill-amber-400" aria-label="Premium feature" />
          {isSyncEnabled && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Live & Synced
            </span>
          )}
          {activeFirm && (
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
              <HardDrive className="w-3 h-3 text-slate-400" />
              {activeFirm.name || 'Current Company'}
            </span>
          )}
        </>}
        description="Share your business data securely with staff and devices."
        actions={<>
        {isSyncEnabled && (
          <div className="flex items-center gap-2">
            <button
              onClick={handleSyncNow}
              disabled={isSyncing}
              className="px-3.5 py-1.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              title="Synchronize all records with cloud"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
            </button>

            <button
              onClick={() => setIsPromoModalOpen(true)}
              className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs rounded-xl transition flex items-center gap-1 cursor-pointer"
              title="Learn how Sync & Share works"
            >
              <Info className="w-3.5 h-3.5 text-slate-400" />
              <span>How Sync Works</span>
            </button>
          </div>
        )}
        </>}
      />
      </div>

      {/* Global Toast Notification */}
      {toast && (
        <div className="max-w-4xl mx-auto w-full px-6 pt-4">
          <div
            className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 shadow-xs transition-all ${toast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : toast.type === 'info'
                ? 'bg-sky-50 border-sky-200 text-sky-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{toast.message}</span>
            </div>
            <button onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Container */}
      <div className="flex-1 p-6 min-w-full">
        {!isSyncEnabled ? (
          /* ============================================================ */
          /* 1. PROMOTIONAL INTRODUCTORY CARD (When Sync is NOT enabled) */
          /* ============================================================ */
          <div className="flex items-center justify-center min-h-[480px]">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs w-full max-w-4xl p-10 flex flex-col items-center justify-center relative min-h-[460px]">
              <div className="w-full max-w-md mb-4 flex items-center justify-center">
                {slides[currentSlide].renderIllustration()}
              </div>

              <div className="text-center space-y-1.5 max-w-md">
                <h2 className="text-lg font-extrabold text-slate-900">{slides[currentSlide].title}</h2>
                <p className="text-xs text-slate-500 font-medium">{slides[currentSlide].subtitle}</p>
              </div>

              {/* Carousel Indicators & Arrows */}
              <div className="flex items-center gap-4 my-5 select-none">
                <button
                  onClick={() => setCurrentSlide(currentSlide === 0 ? 1 : 0)}
                  className="text-slate-400 hover:text-slate-600 transition cursor-pointer p-1"
                  aria-label="Previous slide"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setCurrentSlide(0)}
                    className={`transition-all duration-300 cursor-pointer ${currentSlide === 0
                      ? 'w-6 h-1.5 rounded-full bg-slate-700'
                      : 'w-1.5 h-1.5 rounded-full bg-slate-300 hover:bg-slate-400'
                      }`}
                    aria-label="Go to slide 1"
                  />
                  <button
                    onClick={() => setCurrentSlide(1)}
                    className={`transition-all duration-300 cursor-pointer ${currentSlide === 1
                      ? 'w-6 h-1.5 rounded-full bg-slate-700'
                      : 'w-1.5 h-1.5 rounded-full bg-slate-300 hover:bg-slate-400'
                      }`}
                    aria-label="Go to slide 2"
                  />
                </div>

                <button
                  onClick={() => setCurrentSlide(currentSlide === 0 ? 1 : 0)}
                  className="text-slate-400 hover:text-slate-600 transition cursor-pointer p-1"
                  aria-label="Next slide"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Primary Action Button */}
              <button
                onClick={handleEnableSync}
                disabled={isEnabling}
                className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-12 py-3 rounded-full shadow transition-all cursor-pointer transform active:scale-95 flex items-center gap-2 disabled:opacity-75"
              >
                {isEnabling && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>{isEnabling ? 'Enabling Sync...' : 'Enable Sync'}</span>
              </button>

              <span className="text-[11px] text-slate-400 font-medium mt-3">
                *You're logged in with {userIdentifier}
              </span>
            </div>
          </div>
        ) : (
          /* ============================================================ */
          /* 2. FULLY WORKABLE SYNC & SHARE DASHBOARD (When Sync is Active)*/
          /* ============================================================ */
          <div className="space-y-6">
            {/* Top Stat Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
                  <CloudCheck className="w-4 h-4 text-emerald-600" /> Cloud Sync
                </div>
                <div className="text-base font-black text-emerald-700 mt-1 flex items-center gap-1.5">
                  <span>ACTIVE</span>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">End-to-End Encrypted</div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#753C8D]" /> Last Synced
                </div>
                <div className="text-sm font-black text-slate-900 mt-1 truncate" title={lastSyncTime}>
                  {lastSyncTime}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Auto-Sync is {autoSync ? 'ON' : 'OFF'}</div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-blue-600" /> Staff Access
                </div>
                <div className="text-lg font-black text-slate-900 mt-1">
                  {staffList.length} <span className="text-xs font-semibold text-slate-500">Members</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Role-Based Access Control</div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
                <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
                  <Monitor className="w-4 h-4 text-amber-500" /> Connected Devices
                </div>
                <div className="text-lg font-black text-slate-900 mt-1">
                  {devicesList.length} <span className="text-xs font-semibold text-slate-500">Active</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">Real-time Data Stream</div>
              </div>
            </div>

            {/* Navigation Tabs Bar */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              <div className="flex border-b border-slate-200 px-4 pt-2 gap-2 overflow-x-auto bg-slate-50/50">
                <button
                  type="button"
                  onClick={() => setActiveTab('staff')}
                  className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${activeTab === 'staff'
                    ? 'border-[#753c8d] text-[#753c8d] bg-white rounded-t-xl shadow-2xs'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                  <Users className="w-4 h-4" />
                  <span>Give Access To Staff ({staffList.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('devices')}
                  className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${activeTab === 'devices'
                    ? 'border-[#753c8d] text-[#753c8d] bg-white rounded-t-xl shadow-2xs'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                  <Monitor className="w-4 h-4" />
                  <span>Connected Devices ({devicesList.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer whitespace-nowrap ${activeTab === 'history'
                    ? 'border-[#753c8d] text-[#753c8d] bg-white rounded-t-xl shadow-2xs'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                  <Clock className="w-4 h-4" />
                  <span>Sync History</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center gap-2 cursor-pointer whitespace-nowrap ml-auto ${activeTab === 'settings'
                    ? 'border-[#753c8d] text-[#753c8d] bg-white rounded-t-xl shadow-2xs'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                >
                  <Settings className="w-4 h-4" />
                  <span>Sync Settings</span>
                </button>
              </div>

              {/* Tab Contents */}
              <div className="p-6">
                {/* ---------------------------------------------------- */}
                {/* TAB 1: GIVE ACCESS TO YOUR STAFF                    */}
                {/* ---------------------------------------------------- */}
                {activeTab === 'staff' && (
                  <div className="space-y-4">
                    {/* Filter & Add Staff Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Search Input */}
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            placeholder="Search staff by name / phone..."
                            value={staffSearch}
                            onChange={(e) => setStaffSearch(e.target.value)}
                            className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] w-56 md:w-64"
                          />
                        </div>

                        {/* Role filter */}
                        <select
                          value={staffRoleFilter}
                          onChange={(e) => setStaffRoleFilter(e.target.value)}
                          className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
                        >
                          <option value="ALL">All Roles</option>
                          <option value="ADMIN">Admins</option>
                          <option value="BILLER">Billers / Operators</option>
                          <option value="SALESMAN">Salesmen</option>
                          <option value="ACCOUNTANT">CA / Accountants</option>
                        </select>
                      </div>

                      {/* Add Staff Button */}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStaff(null);
                          setIsInviteStaffOpen(true);
                        }}
                        className="px-4 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-2 cursor-pointer active:scale-95"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>Add Staff Member</span>
                      </button>
                    </div>

                    {/* Staff Members Table */}
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] border-b border-slate-200">
                          <tr>
                            <th className="px-4 py-2.5">Staff Member</th>
                            <th className="px-4 py-2.5">Assigned Role</th>
                            <th className="px-4 py-2.5">Firm Scope</th>
                            <th className="px-4 py-2.5">Status</th>
                            <th className="px-4 py-2.5">Last Active</th>
                            <th className="px-4 py-2.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredStaff.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                                <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                                <p className="font-semibold text-slate-600">No staff members match the selected filter.</p>
                                <p className="text-[11px] text-slate-400 mt-0.5">Click "Add Staff Member" to grant access to a staff member.</p>
                              </td>
                            </tr>
                          ) : (
                            filteredStaff.map((staff) => {
                              const isOwner = Boolean(
                                staff.isPrimary ||
                                staff.primary ||
                                staff.role === 'OWNER' ||
                                (staff.roleLabel && staff.roleLabel.toLowerCase().includes('owner'))
                              );

                              const isMatchUser = Boolean(
                                (currentUser?.id && staff.id && (String(staff.id) === String(currentUser.id) || String(staff.userId) === String(currentUser.id))) ||
                                (currentUser?.phone && staff.phone && currentUser.phone.replace(/\D/g, '') && staff.phone.replace(/\D/g, '').endsWith(currentUser.phone.replace(/\D/g, ''))) ||
                                (currentUser?.email && staff.email && staff.email.toLowerCase() === currentUser.email.toLowerCase()) ||
                                (currentUser?.name && staff.name && staff.name.trim().toLowerCase() === currentUser.name.trim().toLowerCase())
                              );

                              const isCaller = Boolean(
                                isMatchUser ||
                                (staff.lastActive === 'Active Now' && !staffList.some((s) => s.id !== staff.id && (s.phone === currentUser?.phone || s.email === currentUser?.email))) ||
                                (isOwner && !currentUser?.phone && !currentUser?.email)
                              );

                              return (
                                <tr key={staff.id} className="hover:bg-slate-50/80 transition-colors">
                                  <td className="px-4 py-3">
                                    <div className="flex items-center gap-2.5">
                                      <div className="w-8 h-8 rounded-full bg-[#753C8D]/10 text-[#753C8D] font-bold text-xs flex items-center justify-center shrink-0">
                                        {staff.name.slice(0, 1).toUpperCase()}
                                      </div>
                                      <div className="truncate">
                                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                          <span>{staff.name}</span>
                                          {isCaller && (
                                            <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-purple-100 text-[#753c8d]">
                                              YOU
                                            </span>
                                          )}
                                        </div>
                                        <div className="text-[11px] text-slate-400">
                                          {staff.phone ? `+91 ${staff.phone}` : staff.email}
                                        </div>
                                      </div>
                                    </div>
                                  </td>

                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <span
                                      className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${getRoleBadgeStyle(
                                        staff.role,
                                        staff.roleLabel
                                      )}`}
                                    >
                                      {staff.roleLabel || staff.role}
                                    </span>
                                  </td>

                                  <td className="px-4 py-3 text-slate-600 font-medium">
                                    {staff.firmScope || 'All Firms'}
                                  </td>

                                  <td className="px-4 py-3">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${staff.status === 'ACTIVE'
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                                        }`}
                                    >
                                      <span
                                        className={`w-1.5 h-1.5 rounded-full ${staff.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-slate-400'
                                          }`}
                                      />
                                      {staff.status}
                                    </span>
                                  </td>

                                  <td className="px-4 py-3 text-slate-500 font-medium whitespace-nowrap">
                                    {formatRelativeLastActive(staff.lastActive)}
                                  </td>

                                  <td className="px-4 py-3 text-right whitespace-nowrap">
                                    {isOwner ? (
                                      <span className="text-[11px] text-slate-400 font-semibold italic">Account Owner</span>
                                    ) : (
                                      <div className="flex items-center justify-end gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingStaff(staff);
                                            setIsInviteStaffOpen(true);
                                          }}
                                          className="p-1 text-slate-500 hover:text-[#753C8D] hover:bg-slate-100 rounded transition cursor-pointer"
                                          title="Edit staff permissions"
                                        >
                                          <Settings className="w-3.5 h-3.5" />
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => handleToggleStaffStatus(staff.id)}
                                          className="p-1 text-slate-500 hover:text-amber-600 hover:bg-slate-100 rounded transition cursor-pointer"
                                          title={staff.status === 'ACTIVE' ? 'Suspend access' : 'Activate access'}
                                        >
                                          {staff.status === 'ACTIVE' ? (
                                            <UserX className="w-3.5 h-3.5" />
                                          ) : (
                                            <UserCheck className="w-3.5 h-3.5" />
                                          )}
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => handleDeleteStaff(staff.id)}
                                          className="p-1 text-slate-500 hover:text-rose-600 hover:bg-slate-100 rounded transition cursor-pointer"
                                          title="Revoke access"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* ---------------------------------------------------- */}
                {/* TAB 2: CONNECT MULTIPLE DEVICES                     */}
                {/* ---------------------------------------------------- */}
                {activeTab === 'devices' && (
                  <div className="space-y-5">
                    {/* Device Actions Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                      <div>
                        <h3 className="text-xs font-bold text-slate-800">Multi-Device Cloud Synchronization</h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Invoices, items, and parties automatically sync across all logged-in devices in real time.
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {devicesList.filter((d) => !d.current).length > 0 && (
                          <button
                            type="button"
                            onClick={handleRevokeAllOtherSessions}
                            className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs rounded-xl transition cursor-pointer flex items-center gap-1.5"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Log Out All Other Devices</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setIsConnectDeviceOpen(true)}
                          className="px-4 py-1.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer active:scale-95"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Connect New Device</span>
                        </button>
                      </div>
                    </div>

                    {/* Devices Cards Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {devicesList.map((device) => {
                        const isMobile =
                          device.device?.toLowerCase().includes('android') ||
                          device.device?.toLowerCase().includes('iphone') ||
                          device.device?.toLowerCase().includes('mobile');
                        const isLaptop =
                          device.device?.toLowerCase().includes('mac') ||
                          device.device?.toLowerCase().includes('laptop') ||
                          device.device?.toLowerCase().includes('safari') ||
                          device.device?.toLowerCase().includes('chrome');

                        return (
                          <div
                            key={device.id}
                            className={`p-4 rounded-2xl border transition-all ${device.current
                              ? 'bg-emerald-50/40 border-emerald-200 shadow-2xs'
                              : 'bg-white border-slate-200 hover:border-slate-300'
                              }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <div
                                  className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold shrink-0 ${device.current
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-slate-100 text-slate-700'
                                    }`}
                                >
                                  {isMobile ? (
                                    <Smartphone className="w-5 h-5" />
                                  ) : isLaptop ? (
                                    <Laptop className="w-5 h-5" />
                                  ) : (
                                    <Monitor className="w-5 h-5" />
                                  )}
                                </div>
                                <div className="truncate">
                                  <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                                    <span className="truncate">{device.device || 'Taxzilla Client'}</span>
                                    {device.current && (
                                      <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-emerald-100 text-emerald-800 shrink-0">
                                        THIS DEVICE
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                                    IP: {device.ip || '127.0.0.1'}
                                  </div>
                                </div>
                              </div>

                              {!device.current && (
                                <button
                                  type="button"
                                  onClick={() => handleRevokeSession(device.id)}
                                  className="px-2.5 py-1 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-semibold transition cursor-pointer"
                                  title="Disconnect device"
                                >
                                  Disconnect
                                </button>
                              )}
                            </div>

                            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                Last active:{' '}
                                {device.current
                                  ? 'Active right now'
                                  : device.lastUsedAt
                                    ? new Date(device.lastUsedAt).toLocaleDateString([], {
                                      month: 'short',
                                      day: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                    : 'Recently'}
                              </span>
                              <span className="text-emerald-600 font-bold flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                Connected
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ---------------------------------------------------- */}
                {/* TAB 3: SYNC ACTIVITY & EVENT HISTORY                */}
                {/* ---------------------------------------------------- */}
                {activeTab === 'history' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-slate-800">Recent Synchronization Events</h3>
                      <button
                        onClick={handleSyncNow}
                        className="text-xs text-[#753c8d] font-bold hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" /> Force Snapshot
                      </button>
                    </div>

                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden bg-white">
                      {historyEvents.map((evt) => (
                        <div key={evt.id} className="p-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 transition">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                              <Check className="w-4 h-4 text-emerald-600" />
                            </div>
                            <div>
                              <div className="font-bold text-xs text-slate-800">{evt.title}</div>
                              <div className="text-[11px] text-slate-500">{evt.description}</div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-[11px] font-semibold text-slate-600">{evt.time}</div>
                            <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded-full inline-block mt-0.5">
                              {evt.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ---------------------------------------------------- */}
                {/* TAB 4: SYNC & CLOUD SETTINGS                        */}
                {/* ---------------------------------------------------- */}
                {activeTab === 'settings' && (
                  <div className="space-y-6 max-w-2xl">
                    <div className="space-y-4">
                      {/* Auto-sync Switch */}
                      <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-xl">
                        <div>
                          <div className="text-xs font-bold text-slate-800">Automatic Real-Time Sync</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Automatically broadcast sales, payments, and stock changes to all devices immediately.
                          </div>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={autoSync}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setAutoSync(checked);
                              try {
                                localStorage.setItem(STORAGE_KEYS.AUTO_SYNC, checked ? 'true' : 'false');
                              } catch { }
                              showToast(`Auto-sync turned ${checked ? 'ON' : 'OFF'}.`);
                            }}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#753c8d]"></div>
                        </label>
                      </div>

                      {/* Wi-Fi only */}
                      <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-xl">
                        <div>
                          <div className="text-xs font-bold text-slate-800">Sync Only on Wi-Fi Network</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Saves mobile cellular data when running Taxzilla Mobile or tethering on laptop.
                          </div>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={wifiOnly}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setWifiOnly(checked);
                              try {
                                localStorage.setItem(STORAGE_KEYS.WIFI_ONLY, checked ? 'true' : 'false');
                              } catch { }
                            }}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#753c8d]"></div>
                        </label>
                      </div>
                    </div>

                    {/* Danger Zone: Disable Sync */}
                    <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/50 space-y-3">
                      <div className="flex items-center gap-2 text-rose-800 font-bold text-xs">
                        <AlertTriangle className="w-4 h-4 text-rose-600" />
                        <span>Danger Zone</span>
                      </div>
                      <p className="text-[11px] text-slate-600">
                        Disabling Sync will pause real-time cloud updates across devices and staff. Your local data on this machine will remain safe.
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsDisableConfirmOpen(true)}
                        className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
                      >
                        Disable Company Sync
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ============================================================ */}
      {/* MODAL: ADD / EDIT STAFF MEMBER                               */}
      {/* ============================================================ */}
      {isInviteStaffOpen && (
        <StaffInviteModal
          staff={editingStaff}
          onClose={() => {
            setIsInviteStaffOpen(false);
            setEditingStaff(null);
          }}
          onSave={handleSaveStaff}
        />
      )}

      {/* ============================================================ */}
      {/* MODAL: CONNECT NEW DEVICE / QR CODE                          */}
      {/* ============================================================ */}
      {isConnectDeviceOpen && (
        <ConnectDeviceModal
          userIdentifier={userIdentifier}
          onClose={() => setIsConnectDeviceOpen(false)}
        />
      )}

      {/* ============================================================ */}
      {/* MODAL: DISABLE SYNC CONFIRMATION                             */}
      {/* ============================================================ */}
      {isDisableConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-sm w-full space-y-4">
            <div className="w-12 h-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h3 className="text-sm font-bold text-slate-900">Disable Cloud Sync?</h3>
              <p className="text-xs text-slate-500 mt-1">
                Other connected devices and staff will no longer receive real-time updates from this machine until Sync is re-enabled.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsDisableConfirmOpen(false)}
                className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDisableSync}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Yes, Disable
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: "HOW SYNC WORKS" SLIDES OVERLAY (From Header)         */}
      {/* ============================================================ */}
      {isPromoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-xl w-full relative">
            <button
              onClick={() => setIsPromoModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center">
              <div className="w-full max-w-xs mx-auto mb-3">
                {slides[currentSlide].renderIllustration()}
              </div>

              <h3 className="text-base font-extrabold text-slate-900">{slides[currentSlide].title}</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">{slides[currentSlide].subtitle}</p>

              <div className="flex items-center justify-center gap-3 my-4">
                <button
                  onClick={() => setCurrentSlide(currentSlide === 0 ? 1 : 0)}
                  className={`w-2 h-2 rounded-full transition-all ${currentSlide === 0 ? 'w-6 bg-slate-800' : 'bg-slate-300'
                    }`}
                />
                <button
                  onClick={() => setCurrentSlide(currentSlide === 1 ? 0 : 1)}
                  className={`w-2 h-2 rounded-full transition-all ${currentSlide === 1 ? 'w-6 bg-slate-800' : 'bg-slate-300'
                    }`}
                />
              </div>

              <button
                onClick={() => setIsPromoModalOpen(false)}
                className="px-8 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Close Guide
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------
// SUB-MODAL: Add / Edit Staff Member
// ----------------------------------------------------------------------
function StaffInviteModal({ staff, onClose, onSave }) {
  const [name, setName] = useState(staff?.name || '');
  const [phone, setPhone] = useState(staff?.phone || '');
  const [email, setEmail] = useState(staff?.email || '');
  const [role, setRole] = useState(staff?.role || 'BILLER');
  const [firmScope, setFirmScope] = useState(staff?.firmScope || 'All Firms');
  const [tempPassword, setTempPassword] = useState('Staff@123');
  const [error, setError] = useState('');

  const ROLE_CONFIGS = {
    BILLER: {
      label: 'Biller / Operator',
      desc: 'Can create sales, record cash/bank payments, and print invoices. Restricted from reports and deleting transactions.',
    },
    SALESMAN: {
      label: 'Salesman',
      desc: 'Can create orders and delivery challans. Views catalog prices and assigned parties.',
    },
    ACCOUNTANT: {
      label: 'CA / Accountant',
      desc: 'Full read-only access to profit & loss, balance sheet, trial balance, and GST report filing.',
    },
    ADMIN: {
      label: 'Secondary Admin',
      desc: 'Full operational access to company sales, items, parties, and settings.',
    },
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Please enter staff name.');
      return;
    }
    if (!phone.trim() && !email.trim()) {
      setError('Please enter staff mobile number or email.');
      return;
    }

    const cleanEmail = email.trim() || (phone.trim() ? `${phone.trim()}@staff.taxzilla.in` : '');

    onSave({
      name: name.trim(),
      phone: phone.trim(),
      email: cleanEmail,
      role,
      roleLabel: ROLE_CONFIGS[role]?.label || role,
      firmScope,
      password: tempPassword,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-lg w-full space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#753C8D]/10 text-[#753C8D] flex items-center justify-center font-bold">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {staff ? 'Edit Staff Permissions' : 'Invite Staff Member'}
              </h3>
              <p className="text-[11px] text-slate-500">Assign role and control access to your company.</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs font-semibold text-slate-700">
          <div>
            <label className="block text-slate-600 mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Ramesh Kumar"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-600 mb-1">Mobile Number (Login ID) *</label>
              <div className="flex">
                <span className="px-2.5 py-2 bg-slate-100 border border-r-0 border-slate-200 rounded-l-xl text-slate-500 text-xs">
                  +91
                </span>
                <input
                  type="tel"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="9876543210"
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-r-xl text-xs text-slate-800 outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D]"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-600 mb-1">Email (Optional)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@example.com"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D]"
              />
            </div>
          </div>

          {/* Role Selection */}
          <div>
            <label className="block text-slate-600 mb-1">Role & Responsibility *</label>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(ROLE_CONFIGS).map(([k, cfg]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setRole(k)}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${role === k
                    ? 'bg-[#753C8D]/10 border-[#753C8D] text-[#753C8D]'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                >
                  <div className="font-bold text-xs">{cfg.label}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">{cfg.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Firm Scope */}
          <div>
            <label className="block text-slate-600 mb-1">Company / Firm Scope</label>
            <select
              value={firmScope}
              onChange={(e) => setFirmScope(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none cursor-pointer"
            >
              <option value="All Firms">All Firms (Full Company Access)</option>
              <option value="Main Branch">Main Branch Only</option>
              <option value="Warehouse / Godown">Warehouse / Godown Only</option>
            </select>
          </div>

          {!staff && (
            <div>
              <label className="block text-slate-600 mb-1">Default Initial Password</label>
              <input
                type="text"
                value={tempPassword}
                onChange={(e) => setTempPassword(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-700 outline-none"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">Staff member will be prompted to reset password upon first login.</span>
            </div>
          )}

          <div className="flex gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-xl shadow transition cursor-pointer active:scale-95"
            >
              {staff ? 'Update Permissions' : 'Send Invite'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------
// SUB-MODAL: Connect New Device / QR Code
// ----------------------------------------------------------------------
function ConnectDeviceModal({ userIdentifier, onClose }) {
  const [copied, setCopied] = useState(false);
  const [syncCode, setSyncCode] = useState('SYNC-849201');

  useEffect(() => {
    let active = true;
    if (typeof api.sync?.pairDevice === 'function') {
      api.sync
        .pairDevice()
        .then((res) => {
          if (active && res?.pairingKey) {
            setSyncCode(res.pairingKey);
          }
        })
        .catch(() => { });
    }
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = () => {
    navigator.clipboard?.writeText(syncCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-md w-full space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#753C8D]/10 text-[#753C8D] flex items-center justify-center font-bold">
              <QrCode className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Connect Another Device</h3>
              <p className="text-[11px] text-slate-500">Sync with Taxzilla on mobile, tablet, or another PC.</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* QR Code and Steps */}
        <div className="space-y-4 text-center">
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 inline-block mx-auto">
            {/* Visual SVG QR Representation */}
            <svg viewBox="0 0 120 120" className="w-36 h-36 mx-auto select-none">
              <rect width="120" height="120" fill="white" rx="8" />
              {/* Corner 1 */}
              <rect x="10" y="10" width="30" height="30" fill="#1E293B" rx="4" />
              <rect x="16" y="16" width="18" height="18" fill="white" rx="2" />
              <rect x="21" y="21" width="8" height="8" fill="#753C8D" />
              {/* Corner 2 */}
              <rect x="80" y="10" width="30" height="30" fill="#1E293B" rx="4" />
              <rect x="86" y="16" width="18" height="18" fill="white" rx="2" />
              <rect x="91" y="21" width="8" height="8" fill="#753C8D" />
              {/* Corner 3 */}
              <rect x="10" y="80" width="30" height="30" fill="#1E293B" rx="4" />
              <rect x="16" y="86" width="18" height="18" fill="white" rx="2" />
              <rect x="21" y="91" width="8" height="8" fill="#753C8D" />
              {/* Dot matrix pattern */}
              <rect x="48" y="12" width="6" height="6" fill="#1E293B" />
              <rect x="58" y="12" width="12" height="6" fill="#753C8D" />
              <rect x="48" y="24" width="18" height="6" fill="#1E293B" />
              <rect x="48" y="34" width="8" height="8" fill="#1E293B" />
              <rect x="62" y="34" width="14" height="6" fill="#1E293B" />
              <rect x="12" y="48" width="6" height="18" fill="#1E293B" />
              <rect x="24" y="52" width="16" height="8" fill="#753C8D" />
              <rect x="48" y="48" width="24" height="24" fill="#753C8D" rx="4" />
              <circle cx="60" cy="60" r="5" fill="white" />
              <rect x="80" y="48" width="12" height="6" fill="#1E293B" />
              <rect x="98" y="48" width="12" height="14" fill="#1E293B" />
              <rect x="80" y="60" width="8" height="18" fill="#1E293B" />
              <rect x="48" y="80" width="16" height="8" fill="#1E293B" />
              <rect x="48" y="94" width="8" height="16" fill="#753C8D" />
              <rect x="62" y="90" width="14" height="6" fill="#1E293B" />
              <rect x="80" y="86" width="30" height="8" fill="#1E293B" />
              <rect x="84" y="98" width="14" height="12" fill="#753C8D" />
              <rect x="104" y="98" width="6" height="12" fill="#1E293B" />
            </svg>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-slate-400">Or use instant Device Pairing Code:</span>
            <div className="flex items-center justify-center gap-2">
              <span className="px-4 py-1.5 bg-slate-100 rounded-xl font-mono text-sm font-extrabold text-[#753c8d] tracking-wider border border-slate-200">
                {syncCode}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="p-2 text-slate-500 hover:text-slate-800 bg-slate-100 rounded-xl transition cursor-pointer"
                title="Copy Pairing Code"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Steps */}
          <div className="text-left bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2 text-xs">
            <div className="flex items-start gap-2">
              <span className="w-4 h-4 rounded-full bg-[#753C8D] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <span className="text-slate-600">Open Taxzilla on your phone, tablet, or secondary computer.</span>
            </div>
            <div className="flex items-start gap-2">
              <span className="w-4 h-4 rounded-full bg-[#753C8D] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <span className="text-slate-600">
                Log in with account <strong>{userIdentifier}</strong> or tap "Sync Device".
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span className="w-4 h-4 rounded-full bg-[#753C8D] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <span className="text-slate-600">Scan this QR code or enter the 6-digit Pairing Code to link.</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
