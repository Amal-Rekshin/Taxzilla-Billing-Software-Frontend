import {
  AlertTriangle,
  Check,
  CloudOff,
  Loader2,
  Lock,
  RefreshCw,
  Unlock,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import settingsStorage, { getActiveAccountName, getActiveFirmId } from '../../utils/settingsStorage';

// Modular Tab Components
import { defaultTemplatesList } from '../../assets/Templates';
import AccountingSettingsTab from './settings/AccountingSettingsTab';
import GeneralSettingsTab from './settings/GeneralSettingsTab';
import ItemSettingsTab from './settings/ItemSettingsTab';
import MultiCurrencySettingsTab from './settings/MultiCurrencySettingsTab';
import PartySettingsTab from './settings/PartySettingsTab';
import PrintSettingsTab from './settings/PrintSettingsTab';
import ServiceRemindersSettingsTab from './settings/ServiceRemindersSettingsTab';
import TaxesGstSettingsTab from './settings/TaxesGstSettingsTab';
import TransactionMessageSettingsTab from './settings/TransactionMessageSettingsTab';
import TransactionSettingsTab from './settings/TransactionSettingsTab';
import SettingsHistoryDialog from './settings/SettingsHistoryDialog';
import { SettingsButton, SettingsNotice } from './settings/ui/SettingsUI';
import {
  MobileSettingsDrawer,
  SettingsCategoryCard,
  SettingsHeader,
  SettingsIdentity,
  SettingsSidebar,
} from './settings/ui/SettingsShell';
import { SETTINGS_CATEGORIES } from './settings/ui/settingsCategories';
import { useSubscriptionReadOnly } from '../common/ReadOnlyNotice';
import './settings/ui/settings-ui.css';

export default function SettingsView({ onNavigateToEditProfile, onNavigateToRoute }) {
  // A tab requested by another screen (top bar menu, onboarding checklist …) opens that category directly;
  // otherwise phones start on the category list and wide screens on General.
  // The initializer must stay pure (React may call it twice in development); the one-shot key is cleared after mount.
  const [initialTab] = useState(() => {
    try {
      const q = new URLSearchParams(window.location.search).get('tab');
      if (q) return { tab: String(q).toUpperCase(), explicit: true };
      const savedTab = sessionStorage.getItem('taxzilla_active_settings_tab');
      if (savedTab) return { tab: savedTab, explicit: true };
    } catch {}
    return { tab: 'GENERAL', explicit: false };
  });
  useEffect(() => {
    try {
      sessionStorage.removeItem('taxzilla_active_settings_tab');
    } catch {}
  }, []);
  const [activeTab, setActiveTab] = useState(initialTab.tab);
  /** Phones/tablets show one thing at a time: the category list or the open category. */
  const [mobilePane, setMobilePane] = useState(initialTab.explicit ? 'detail' : 'list');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const contentRef = useRef(null);
  const printDirtyRef = useRef(false);

  useEffect(() => {
    const handleSetTab = (e) => {
      if (e?.detail) {
        setActiveTab(e.detail);
        setMobilePane('detail');
      }
    };
    window.addEventListener('taxzilla_set_settings_tab', handleSetTab);
    return () => window.removeEventListener('taxzilla_set_settings_tab', handleSetTab);
  }, []);

  const [sidebarSearch, setSidebarSearch] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  // INITIALIZE SETTINGS FROM PERSISTENT STORAGE
  const [settingsState, setSettingsState] = useState(() => settingsStorage.getSettings());

  // Active firm (account) whose settings are being edited
  const [firmId, setFirmId] = useState(() => getActiveFirmId());

  // Server hydration + save status for this firm
  const [hydrationState, setHydrationState] = useState(() => settingsStorage.getHydrationState(getActiveFirmId()));
  const [hydrationError, setHydrationError] = useState('');
  const [syncStatus, setSyncStatus] = useState(() => settingsStorage.getSyncStatus());

  // Passcode authentication state for Settings (unlock is remembered per firm for this tab only)
  const [isPasscodeUnlocked, setIsPasscodeUnlocked] = useState(() => settingsStorage.isPasscodeUnlocked(getActiveFirmId()));
  const [enteredPin, setEnteredPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [isVerifyingPin, setIsVerifyingPin] = useState(false);

  const handleUnlockSettings = async (e) => {
    e.preventDefault();
    setIsVerifyingPin(true);
    try {
      const ok = await settingsStorage.verifyPasscode(enteredPin, firmId);
      if (ok) {
        settingsStorage.markPasscodeUnlocked(firmId);
        setIsPasscodeUnlocked(true);
        setPinError('');
        setEnteredPin('');
        showNotification('Settings unlocked successfully');
      } else {
        setPinError('Incorrect 4-digit PIN. Please try again.');
      }
    } catch (err) {
      setPinError(err?.message || 'Could not verify the PIN. Check your connection and try again.');
    } finally {
      setIsVerifyingPin(false);
    }
  };

  // Track hydration and save status
  useEffect(() => {
    const offHydration = settingsStorage.onHydration((detail) => {
      if (detail?.firmId !== getActiveFirmId()) return;
      setHydrationState(detail.state);
      setHydrationError(detail.state === 'error' ? detail.message || 'Could not load settings' : '');
      if (detail.state === 'ready') {
        setSettingsState(settingsStorage.getSettings(detail.firmId));
      }
    });
    const offSync = settingsStorage.onSyncStatus((detail) => setSyncStatus(detail));
    // Make sure the active firm is loaded from the server when the screen opens.
    settingsStorage.hydrate(getActiveFirmId()).catch(() => {});
    return () => {
      offHydration();
      offSync();
    };
  }, []);

  const handleRetryLoad = () => {
    setHydrationError('');
    settingsStorage.hydrate(firmId, { force: true }).catch(() => {});
  };

  const [accountName, setAccountName] = useState(() => getActiveAccountName());

  // Subscribe to live settings updates
  useEffect(() => {
    const unsubscribe = settingsStorage.subscribe((updated) => {
      setSettingsState((prev) => ({ ...prev, ...updated }));
    });
    return unsubscribe;
  }, []);

  // Listen for account/firm session changes to reload account-specific settings
  useEffect(() => {
    const handleAccountSwitch = () => {
      const nextFirmId = getActiveFirmId();
      const fresh = settingsStorage.getSettings(nextFirmId);
      setFirmId(nextFirmId);
      setHydrationState(settingsStorage.getHydrationState(nextFirmId));
      setIsPasscodeUnlocked(settingsStorage.isPasscodeUnlocked(nextFirmId));
      setEnteredPin('');
      setPinError('');
      setSettingsState(fresh);
      setAccountName(getActiveAccountName());
      if (fresh.printerType) setPrinterType(fresh.printerType);
      if (fresh.selectedTemplate) setSelectedTemplate(fresh.selectedTemplate);
      if (fresh.themeColor) setThemeColor(fresh.themeColor);
    };

    window.addEventListener('taxzilla_active_firm_changed', handleAccountSwitch);
    window.addEventListener('taxzilla_user_session_switched', handleAccountSwitch);
    window.addEventListener('taxzilla_auth_changed', handleAccountSwitch);
    return () => {
      window.removeEventListener('taxzilla_active_firm_changed', handleAccountSwitch);
      window.removeEventListener('taxzilla_user_session_switched', handleAccountSwitch);
      window.removeEventListener('taxzilla_auth_changed', handleAccountSwitch);
    };
  }, []);

  // --- PRINT TAB STATE (Synchronized with settingsStorage) ---
  const [printerType, setPrinterType] = useState(() => settingsState.printerType || 'REGULAR');
  const [printSubTab, setPrintSubTab] = useState('CHANGE_LAYOUT'); // 'CHANGE_LAYOUT' | 'CHANGE_COLORS'
  const [selectedTemplate, setSelectedTemplate] = useState(() => settingsState.selectedTemplate || 'tally');
  const [themeColor, setThemeColor] = useState(() => settingsState.themeColor || '#753C8D');

  const [notificationMsg, setNotificationMsg] = useState('');
  // Read-Only Mode: a settings change is a write (the server refuses it), so it shows the read-only notice instead.
  const { isReadOnly, guardWriteAction } = useSubscriptionReadOnly();

  const showNotification = (msg) => {
    setNotificationMsg(msg);
    setTimeout(() => setNotificationMsg(''), 3000);
  };

  const handlePrintStateChange = (key) => guardWriteAction(() => {
    const nextVal = !settingsState[key];
    const updated = settingsStorage.updateSetting(key, nextVal);
    setSettingsState(updated);
    showNotification('Print configuration saved');
  });

  const handleCheckboxChange = (key) => guardWriteAction(() => {
    const nextVal = !settingsState[key];
    const updated = settingsStorage.updateSetting(key, nextVal);
    setSettingsState(updated);
    showNotification(`${key.replace(/([A-Z])/g, ' $1').toLowerCase()} updated`);
  });

  const handleValueChange = (key, val, customMsg = '') => {
    // Switching workspace is not a settings change: it still works in Read-Only Mode (shown, not saved).
    if (isReadOnly && key === 'activeFirm') {
      setSettingsState((prev) => ({ ...prev, activeFirm: val }));
      showNotification(customMsg);
      return;
    }
    guardWriteAction(() => {
      const updated = settingsStorage.updateSetting(key, val);
      setSettingsState(updated);
      showNotification(customMsg || `${key.replace(/([A-Z])/g, ' $1').toLowerCase()} saved`);
    });
  };

  const handleSetPrinterType = (type) => guardWriteAction(() => {
    setPrinterType(type);
    settingsStorage.updateSetting('printerType', type);
    showNotification(`Active printer set to ${type}`);
  });

  const handleSetSelectedTemplate = (tpl) => guardWriteAction(() => {
    setSelectedTemplate(tpl);
    settingsStorage.updateSetting('selectedTemplate', tpl);
    showNotification(`Invoice template changed to ${tpl}`);
  });

  const handleSetThemeColor = (color) => guardWriteAction(() => {
    setThemeColor(color);
    settingsStorage.updateSetting('themeColor', color);
    showNotification(`Print theme color updated`);
  });

  const templatesList = defaultTemplatesList;

  const themeColors = [
    { id: 'brandPurple', code: '#753C8D', label: 'Brand Purple (#753C8D)' },
    { id: 'brandGreen', code: '#85C041', label: 'Brand Green (#85C041)' },
    { id: 'slate', code: '#1E293B', label: 'Dark Slate' },
    { id: 'blue', code: '#2563EB', label: 'Royal Blue' },
    { id: 'emerald', code: '#059669', label: 'Emerald' },
    { id: 'rajah', code: '#F7AD73', label: 'Rajah Orange' },
  ];


  const categories = SETTINGS_CATEGORIES;
  const activeCategory = categories.find((c) => c.id === activeTab) || categories[0];

  const zoomLevels = ['70%', '80%', '90%', '100%', '110%', '115%', '120%', '130%'];

  const InfoTag = ({ text = 'Click for details' }) => (
    <span
      className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-slate-300 text-slate-700 text-[9px] font-bold ml-1.5 cursor-pointer hover:bg-slate-400 select-none"
      title={text}
    >
      i
    </span>
  );

  // Search: a typed term is remembered while a category is opened, so the matching setting can be scrolled to and
  // highlighted once that category has rendered.
  const pendingRevealRef = useRef('');

  const openCategory = useCallback((id, { reveal = '' } = {}) => {
    if (activeTab === 'PRINT' && id !== 'PRINT' && printDirtyRef.current) {
      if (!window.confirm('You have unsaved print settings changes. Discard them and leave Print Settings?')) {
        return;
      }
      printDirtyRef.current = false;
    }
    setActiveTab(id);
    setMobilePane('detail');
    setDrawerOpen(false);
    pendingRevealRef.current = reveal;
    if (!reveal) contentRef.current?.scrollTo?.({ top: 0 });
  }, [activeTab]);

  const handleSelectCategory = (id) => openCategory(id, { reveal: sidebarSearch.trim() });

  const handleSearchSubmit = (results) => {
    if (results?.length) openCategory(results[0].category.id, { reveal: sidebarSearch.trim() });
  };

  useEffect(() => {
    const term = pendingRevealRef.current;
    if (!term) return undefined;
    // Wait a frame for the category to render, then find the first visible text that matches.
    const timer = setTimeout(() => {
      pendingRevealRef.current = '';
      const root = contentRef.current?.querySelector('.tz-settings-body');
      if (!root || typeof document.createTreeWalker !== 'function') return;
      const needle = term.toLowerCase();
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        if (node.nodeValue && node.nodeValue.toLowerCase().includes(needle)) {
          const el = node.parentElement?.closest('label, .tz-row, h3, h4, p, span, div');
          if (el && el.getClientRects().length > 0) {
            el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
            el.classList.add('tz-search-hit');
            setTimeout(() => el.classList.remove('tz-search-hit'), 2200);
            return;
          }
        }
        node = walker.nextNode();
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [activeTab, mobilePane]);

  const openHistory = () => {
    setDrawerOpen(false);
    setShowHistory(true);
  };

  const identity = (
    <SettingsIdentity
      accountName={accountName}
      status={<SyncStatusPill hydrationState={hydrationState} syncStatus={syncStatus} onRetry={() => settingsStorage.retrySync()} />}
    />
  );

  const navProps = {
    categories,
    activeId: activeTab,
    onSelect: handleSelectCategory,
    query: sidebarSearch,
    onQueryChange: setSidebarSearch,
    onSearchSubmit: handleSearchSubmit,
    identity,
    onOpenHistory: openHistory,
  };

  const isLocked = settingsState.enablePasscode && settingsStorage.isPasscodeSet(firmId) && !isPasscodeUnlocked;

  return (
    <div className="tz-settings @container/settings relative flex h-full flex-1 overflow-hidden bg-slate-50 font-sans">
      {/* Toast */}
      {notificationMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-4 bottom-4 z-[80] mx-auto flex max-w-sm items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg sm:inset-x-auto sm:bottom-auto sm:right-6 sm:top-20 sm:mx-0"
        >
          <Check className="h-4 w-4 shrink-0 text-emerald-400" />
          <span className="min-w-0">{notificationMsg}</span>
        </div>
      )}

      <SettingsSidebar {...navProps} />
      <MobileSettingsDrawer {...navProps} open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <SettingsHistoryDialog open={showHistory} onClose={() => setShowHistory(false)} firmId={firmId} />

      {/* Phones/tablets: category list (one category opens at a time) */}
      <div className={`tz-scroll min-w-0 flex-1 overflow-y-auto @3xl/settings:hidden ${mobilePane === 'list' ? '' : 'hidden'}`}>
        <SettingsCategoryCard {...navProps} />
      </div>

      {/* Open category */}
      <main
        ref={contentRef}
        className={`tz-scroll relative min-w-0 flex-1 flex-col overflow-y-auto @3xl/settings:flex ${mobilePane === 'detail' ? 'flex' : 'hidden'}`}
        aria-label={`${activeCategory.label} settings`}
      >
        <div className="mx-auto flex w-full flex-1 flex-col px-4 pb-10 pt-0 @3xl/settings:px-6 @3xl/settings:pt-6 @7xl/settings:px-8">
          <div className="pt-0 @3xl/settings:pt-0">
            <SettingsHeader
              category={activeCategory}
              onBack={() => setMobilePane('list')}
              onOpenMenu={() => setDrawerOpen(true)}
            />
          </div>

          {hydrationState === 'error' && (
            <SettingsNotice
              tone="error"
              icon={CloudOff}
              title="Couldn't load this account's settings from the server."
              className="mb-4"
              action={
                <SettingsButton size="sm" variant="danger" icon={RefreshCw} onClick={handleRetryLoad}>
                  Retry
                </SettingsButton>
              }
            >
              {hydrationError || 'Showing the last saved copy on this device.'} Changes will be saved once the connection is back.
            </SettingsNotice>
          )}
          {hydrationState === 'loading' && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-600" aria-live="polite">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading settings for {accountName}…
            </div>
          )}

          {isLocked ? (
            <div className="flex flex-1 items-center justify-center py-12">
              <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand-purple-bg text-theme-purple">
                  <Lock className="h-6 w-6" />
                </div>
                <h3 className="mb-1 text-base font-semibold text-slate-900">Passcode Protected</h3>
                <p className="mb-4 text-xs text-slate-500">Enter your 4-digit security PIN to access system settings.</p>
                <form onSubmit={handleUnlockSettings} className="space-y-3">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    autoFocus
                    aria-label="4-digit PIN"
                    placeholder="• • • •"
                    value={enteredPin}
                    onChange={(e) => {
                      setEnteredPin(e.target.value.replace(/\D/g, ''));
                      setPinError('');
                    }}
                    className="mx-auto block h-12 w-40 rounded-xl border border-slate-300 bg-white px-3 text-center text-xl font-bold tracking-widest outline-none focus:border-theme-purple focus:ring-2 focus:ring-theme-purple/15"
                  />
                  {pinError && <p className="text-xs font-medium text-rose-600">{pinError}</p>}
                  <SettingsButton
                    type="submit"
                    variant="primary"
                    icon={Unlock}
                    loading={isVerifyingPin}
                    disabled={enteredPin.length !== 4}
                    className="w-full"
                  >
                    Unlock Settings
                  </SettingsButton>
                </form>
              </div>
            </div>
          ) : (
            <div className="tz-settings-body min-w-0">
              {activeTab === 'GENERAL' && (
                <GeneralSettingsTab
                  settingsState={settingsState}
                  handleCheckboxChange={handleCheckboxChange}
                  handleValueChange={handleValueChange}
                  setSettingsState={setSettingsState}
                  InfoTag={InfoTag}
                  zoomLevels={zoomLevels}
                  showNotification={showNotification}
                  onNavigateToEditProfile={onNavigateToEditProfile}
                  onNavigateToRoute={onNavigateToRoute}
                />
              )}

              {activeTab === 'TRANSACTION' && (
                <TransactionSettingsTab
                  settingsState={settingsState}
                  handleCheckboxChange={handleCheckboxChange}
                  handleValueChange={handleValueChange}
                  setSettingsState={setSettingsState}
                  InfoTag={InfoTag}
                />
              )}

              {activeTab === 'PRINT' && (
                <PrintSettingsTab
                  roleScope="USER"
                  onDirtyChange={(dirty) => { printDirtyRef.current = dirty; }}
                  printerType={printerType}
                  setPrinterType={handleSetPrinterType}
                  printSubTab={printSubTab}
                  setPrintSubTab={setPrintSubTab}
                  templatesList={templatesList}
                  selectedTemplate={selectedTemplate}
                  setSelectedTemplate={handleSetSelectedTemplate}
                  themeColors={themeColors}
                  themeColor={themeColor}
                  setThemeColor={handleSetThemeColor}
                  printState={settingsState}
                  setPrintState={setSettingsState}
                  handlePrintStateChange={handlePrintStateChange}
                  showNotification={showNotification}
                  InfoTag={InfoTag}
                />
              )}

              {activeTab === 'TAXES_GST' && (
                <TaxesGstSettingsTab
                  settingsState={settingsState}
                  handleCheckboxChange={handleCheckboxChange}
                  handleValueChange={handleValueChange}
                  showNotification={showNotification}
                  InfoTag={InfoTag}
                />
              )}

              {activeTab === 'TRANSACTION_MESSAGE' && (
                <TransactionMessageSettingsTab
                  settingsState={settingsState}
                  handleCheckboxChange={handleCheckboxChange}
                  handleValueChange={handleValueChange}
                  showNotification={showNotification}
                  InfoTag={InfoTag}
                />
              )}

              {activeTab === 'PARTY' && (
                <PartySettingsTab
                  settingsState={settingsState}
                  handleCheckboxChange={handleCheckboxChange}
                  handleValueChange={handleValueChange}
                  showNotification={showNotification}
                  InfoTag={InfoTag}
                />
              )}

              {activeTab === 'ITEM' && (
                <ItemSettingsTab
                  settingsState={settingsState}
                  handleCheckboxChange={handleCheckboxChange}
                  handleValueChange={handleValueChange}
                  showNotification={showNotification}
                  InfoTag={InfoTag}
                />
              )}

              {activeTab === 'ACCOUNTING' && (
                <AccountingSettingsTab
                  settingsState={settingsState}
                  handleCheckboxChange={handleCheckboxChange}
                  handleValueChange={handleValueChange}
                  showNotification={showNotification}
                  InfoTag={InfoTag}
                />
              )}

              {activeTab === 'SERVICE_REMINDERS' && (
                <ServiceRemindersSettingsTab
                  settingsState={settingsState}
                  handleCheckboxChange={handleCheckboxChange}
                  handleValueChange={handleValueChange}
                  showNotification={showNotification}
                  InfoTag={InfoTag}
                />
              )}

              {activeTab === 'MULTI_CURRENCY' && (
                <MultiCurrencySettingsTab
                  settingsState={settingsState}
                  handleCheckboxChange={handleCheckboxChange}
                  handleValueChange={handleValueChange}
                  showNotification={showNotification}
                  InfoTag={InfoTag}
                />
              )}

            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function SyncStatusPill({ hydrationState, syncStatus, onRetry }) {
  if (hydrationState === 'local') {
    return (
      <p className="mt-1 text-[11px] font-medium leading-4 text-amber-700" title="Sign in and select a firm to save settings to your account">
        Not signed in to a firm — changes stay on this device
      </p>
    );
  }
  const status = syncStatus?.status;
  if (status === 'saving') {
    return (
      <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500" aria-live="polite">
        <Loader2 className="h-3 w-3 animate-spin" /> Saving…
      </p>
    );
  }
  if (status === 'error') {
    return (
      <p className="mt-1 inline-flex flex-wrap items-center gap-1 text-[11px] font-medium text-rose-600" role="alert" title={syncStatus.message}>
        <AlertTriangle className="h-3 w-3" /> {syncStatus.message ? syncStatus.message.slice(0, 60) : 'Save failed'}
        <button type="button" onClick={onRetry} className="ml-1 underline cursor-pointer">
          Retry
        </button>
      </p>
    );
  }
  if (status === 'saved') {
    return (
      <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-green-700" aria-live="polite">
        <Check className="h-3 w-3" /> All changes saved to your account
      </p>
    );
  }
  return null;
}
