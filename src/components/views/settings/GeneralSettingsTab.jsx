import {
  Building2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  DatabaseBackup,
  Download,
  Edit3,
  FileStack,
  Loader2,
  Lock,
  PlayCircle,
  Plus,
  Smartphone,
  Warehouse,
  X,
  ZoomIn,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import settingsStorage from '../../../utils/settingsStorage';
import FirmManagementModal from '../../common/FirmManagement';
import { applyAppZoom } from '../../../utils/zoomUtils';
import {
  SettingsActionButtons,
  SettingsButton,
  SettingsCardGrid,
  SettingsInfo,
  SettingsNotice,
  SettingsRow,
  SettingsRows,
  SettingsSectionCard,
  SettingsSelect,
  SettingsToggle,
  SettingsToggleRow,
} from './ui/SettingsUI';

export default function GeneralSettingsTab({
  settingsState = {},
  handleCheckboxChange,
  handleValueChange,
  setSettingsState,
  InfoTag,
  zoomLevels = ['70%', '80%', '90%', '100%', '110%', '115%', '120%', '130%'],
  showNotification,
  onNavigateToEditProfile,
  onNavigateToRoute,
}) {
  const [selectedZoom, setSelectedZoom] = useState(settingsState.zoomLevel || '100%');

  // Modals state
  const [isPasscodeModalOpen, setIsPasscodeModalOpen] = useState(false);
  const [passcodeVal, setPasscodeVal] = useState('');
  const [confirmPasscodeVal, setConfirmPasscodeVal] = useState('');
  const [passcodeError, setPasscodeError] = useState('');
  const [isSavingPasscode, setIsSavingPasscode] = useState(false);

  const [isVideoModalOpen, setIsVideoModalOpen] = useState(false);
  const [isBackupLoading, setIsBackupLoading] = useState(false);
  const [firmManagerOpen, setFirmManagerOpen] = useState(false);
  const [editingFirm, setEditingFirm] = useState(null);

  // Multi-Firm State & Persistence
  const authContext = useAuth?.() || {};
  const authFirms = authContext.firms;
  const activeFirm = authContext.activeFirm;
  const switchFirm = authContext.switchFirm;
  const refreshMe = authContext.refreshMe;

  const [firmsList, setFirmsList] = useState(() => {
    if (Array.isArray(authFirms) && authFirms.length > 0) return authFirms;
    try {
      const stored = localStorage.getItem('taxzilla_firms') || sessionStorage.getItem('taxzilla_firms');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [];
  });
  const [isFirmsLoading, setIsFirmsLoading] = useState(false);
  const [switchingFirmId, setSwitchingFirmId] = useState(null);

  const fetchAllFirms = useCallback(async () => {
    try {
      setIsFirmsLoading(true);
      if (typeof api?.firms?.list === 'function') {
        const res = await api.firms.list();
        if (Array.isArray(res) && res.length > 0) {
          setFirmsList(res);
          try {
            localStorage.setItem('taxzilla_firms', JSON.stringify(res));
          } catch {}
          return;
        }
      }
    } catch (err) {
      console.warn('Could not load firms list:', err);
    } finally {
      setIsFirmsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllFirms();
  }, [fetchAllFirms]);

  useEffect(() => {
    if (Array.isArray(authFirms) && authFirms.length > 0) {
      setFirmsList(authFirms);
    }
  }, [authFirms]);

  useEffect(() => {
    const handleFirmChange = () => {
      fetchAllFirms();
    };
    window.addEventListener('taxzilla_active_firm_changed', handleFirmChange);
    return () => window.removeEventListener('taxzilla_active_firm_changed', handleFirmChange);
  }, [fetchAllFirms]);

  const displayFirms = useMemo(() => {
    if (firmsList && firmsList.length > 0) return firmsList;
    if (activeFirm) return [activeFirm];
    return [
      {
        id: 'default-firm',
        name: settingsState.activeFirm || 'Taxzilla Accounts & Billing',
        isDefault: true,
        status: 'ACTIVE',
      },
    ];
  }, [firmsList, activeFirm, settingsState.activeFirm]);

  const isCurrentFirm = useCallback(
    (firm) => {
      if (activeFirm?.id && firm?.id) {
        return String(activeFirm.id) === String(firm.id);
      }
      if (firm?.name && settingsState?.activeFirm) {
        return firm.name.trim().toLowerCase() === settingsState.activeFirm.trim().toLowerCase();
      }
      return Boolean(firm?.isDefault);
    },
    [activeFirm, settingsState?.activeFirm]
  );

  const handleSwitchFirm = async (firm) => {
    if (isCurrentFirm(firm) || switchingFirmId) return;
    setSwitchingFirmId(firm.id);
    try {
      if (typeof switchFirm === 'function') {
        await switchFirm(firm);
      } else if (typeof api?.firms?.switch === 'function') {
        await api.firms.switch(firm.id);
      }
      if (handleValueChange) {
        handleValueChange('activeFirm', firm.name, `Active workspace switched to ${firm.name}`);
      } else {
        setSettingsState?.((prev) => ({ ...prev, activeFirm: firm.name }));
        if (showNotification) showNotification(`Active workspace switched to ${firm.name}`);
      }
      refreshMe?.().catch?.(() => {});
    } catch (err) {
      if (showNotification) {
        showNotification(err?.message || 'Could not switch firm');
      }
    } finally {
      setSwitchingFirmId(null);
    }
  };

  const currentIndex =
    zoomLevels.indexOf(selectedZoom) >= 0 ? zoomLevels.indexOf(selectedZoom) : 3;

  const handleSliderChange = (e) => {
    const idx = parseInt(e.target.value, 10);
    const val = zoomLevels[idx] || '100%';
    setSelectedZoom(val);
  };

  const handleApplyZoom = () => {
    applyAppZoom(selectedZoom);
    if (handleValueChange) {
      handleValueChange('zoomLevel', selectedZoom, `Applied ${selectedZoom} Screen Scale`);
    } else {
      setSettingsState((prev) => ({ ...prev, zoomLevel: selectedZoom }));
      if (showNotification) showNotification(`Applied ${selectedZoom} Screen Scale`);
    }
  };

  // Passcode Save Handler — the PIN is hashed and stored on the server for this firm only.
  const handleSavePasscode = async (e) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(passcodeVal || '')) {
      setPasscodeError('Please enter a 4-digit numeric PIN.');
      return;
    }
    if (passcodeVal !== confirmPasscodeVal) {
      setPasscodeError('PINs do not match. Please verify.');
      return;
    }
    setPasscodeError('');
    setIsSavingPasscode(true);
    try {
      await settingsStorage.setPasscode(passcodeVal);
      if (handleValueChange) {
        handleValueChange('enablePasscode', true, 'Passcode protection activated for this account');
      }
      setPasscodeVal('');
      setConfirmPasscodeVal('');
      setIsPasscodeModalOpen(false);
    } catch (err) {
      setPasscodeError(err?.message || 'Could not save the passcode. Please try again.');
    } finally {
      setIsSavingPasscode(false);
    }
  };

  const handleDisablePasscode = async () => {
    try {
      await settingsStorage.clearPasscode();
      handleCheckboxChange('enablePasscode');
    } catch (err) {
      if (showNotification) showNotification(err?.message || 'Could not remove the passcode');
    }
  };

  // Backup Now Handler
  const handleBackupNow = () => {
    try {
      setIsBackupLoading(true);
      // Only the active account's own configuration — never other accounts cached on this device.
      const backupData = {
        app: 'Taxzilla Billing',
        type: 'firm-settings-backup',
        ...settingsStorage.exportFirmSnapshot(),
      };

      // Create download blob
      const blob = new Blob([JSON.stringify(backupData, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const nowStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.href = url;
      a.download = `taxzilla_settings_backup_${nowStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      const timestampDisplay =
        new Date().toLocaleDateString('en-GB') +
        ' | ' +
        new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

      if (handleValueChange) {
        handleValueChange('lastBackup', timestampDisplay, 'System backup exported successfully!');
      }

      setIsBackupLoading(false);
    } catch (err) {
      console.error(err);
      setIsBackupLoading(false);
      alert('Unable to generate backup: ' + err.message);
    }
  };

  // Info details definitions
  const infoDescriptions = {
    enablePasscode: 'Enforces a 4-digit security PIN before opening the application or editing sensitive invoices.',
    currency: 'The default currency symbol applied to all sales, purchases, rate cards, and reports.',
    decimalPlaces: 'Precision format for financial figures (0 = round to whole rupees, 2 = standard 0.00).',
    gstinNumber: 'Mandates GSTIN number validation across party masters and tax invoices.',
    stopSaleNegativeStock: 'Blocks final creation of Sale Invoices if available physical stock in godown is insufficient.',
    mergeIdenticalLines: 'On save, lines with the same item, batch, price, tax and discount (and no serial numbers) are merged into one line with the combined quantity.',
    blockNewItemsTxn: 'Prevents cashiers from creating ad-hoc items during invoice generation; forces selection from catalog.',
    blockNewPartiesTxn: 'Disallows adding new party profiles directly on billing screens; must be registered in Parties master.',
    estimateQuotation: 'Enables Estimate and Quotation document vouchers that can later be converted into official Tax Invoices.',
    proformaInvoice: 'Enables drafting Proforma Invoices before final dispatch or payment receipt.',
    salePurchaseOrder: 'Enables tracking customer Sale Orders and vendor Purchase Orders with pending delivery tracking.',
    otherIncome: 'Provides specialized journal and receipt entries for non-operational incomes (interest, scrap sale, rent).',
    deliveryChallan: 'Enables transportation Delivery Challans for stock movement without immediate tax invoice creation.',
    multiFirm: 'Allows managing multiple legal entities or GST branches under a single Taxzilla workspace.',
    godownManagement: 'Enables multi-store warehouse management with intra-company Stock Transfer vouchers.',
    autoBackup: 'Your firm data is stored on Taxzilla servers. Scheduled automatic downloads are not available yet; use Backup Now to download a copy of this firm\'s settings.',
    auditTrail: 'Records detailed user timestamps, IP addresses, and actions for statutory audit compliance.',
  };

  const renderInfo = (key) => <SettingsInfo text={infoDescriptions[key]} />;

  const toggle = (key, label, { defaultOn = false, ...rest } = {}) => (
    <SettingsToggleRow
      key={key}
      label={label}
      info={renderInfo(key)}
      checked={defaultOn ? settingsState[key] !== false : !!settingsState[key]}
      onChange={() => handleCheckboxChange(key)}
      {...rest}
    />
  );

  const managedCurrencies =
    Array.isArray(settingsState.currencies) && settingsState.currencies.length > 0
      ? settingsState.currencies
      : settingsStorage.getCurrencies();
  const activeCurrency = settingsState.currency || managedCurrencies.find((c) => c.isBase)?.symbol || '₹';
  const hasActiveInList = managedCurrencies.some((c) => c.symbol === activeCurrency);
  const decimalPlaces = settingsState.decimalPlaces !== undefined ? settingsState.decimalPlaces : 2;

  const setDecimals = (next) => {
    if (handleValueChange) {
      handleValueChange('decimalPlaces', next, `Precision set to ${next} decimal places`);
    } else {
      setSettingsState((p) => ({ ...p, decimalPlaces: next }));
    }
  };

  return (
    <div className="relative">
      <SettingsCardGrid layout="columns">
        {/* ---------------------------------------------------------------- Application */}
        <SettingsSectionCard icon={Smartphone} title="Application" description="Security, currency and how documents behave for this firm." flush>
          <SettingsRows>
            <SettingsToggleRow
              label="Enable Passcode"
              info={renderInfo('enablePasscode')}
              checked={!!settingsState.enablePasscode}
              onChange={() => {
                if (!settingsState.enablePasscode) {
                  setIsPasscodeModalOpen(true);
                } else {
                  handleDisablePasscode();
                }
              }}
              trailing={
                settingsState.enablePasscode ? (
                  <SettingsButton size="sm" variant="ghost" className="text-theme-purple" icon={Lock} onClick={() => setIsPasscodeModalOpen(true)}>
                    Change PIN
                  </SettingsButton>
                ) : null
              }
            />

            <SettingsRow
              label="Business Currency"
              info={renderInfo('currency')}
              htmlFor="tz-business-currency"
              control={
                <SettingsSelect
                  id="tz-business-currency"
                  value={activeCurrency}
                  className="w-44"
                  onChange={(e) => {
                    const c = e.target.value;
                    if (handleValueChange) {
                      handleValueChange('currency', c, `Active currency updated to ${c}`);
                    } else {
                      settingsStorage.updateSetting('currency', c);
                      setSettingsState((prev) => ({ ...prev, currency: c }));
                    }
                  }}
                >
                  {managedCurrencies.map((curr) => (
                    <option key={curr.id ?? curr.symbol} value={curr.symbol}>
                      {`${curr.symbol} (${curr.name})`}
                    </option>
                  ))}
                  {!hasActiveInList && <option value={activeCurrency}>{activeCurrency}</option>}
                </SettingsSelect>
              }
            />

            <SettingsRow
              label="Amount decimal places"
              description={`Example: ${(0).toFixed(decimalPlaces)}`}
              info={renderInfo('decimalPlaces')}
              control={
                <div className="inline-flex h-9 items-stretch overflow-hidden rounded-lg border border-slate-300 bg-white">
                  <input
                    type="text"
                    readOnly
                    aria-label="Decimal places"
                    value={decimalPlaces}
                    className="w-10 text-center text-[13px] font-semibold text-slate-800 outline-none select-none"
                  />
                  <div className="flex flex-col border-l border-slate-200">
                    <button
                      type="button"
                      aria-label="Increase decimal places"
                      disabled={decimalPlaces >= 4}
                      onClick={() => setDecimals(Math.min(4, (settingsState.decimalPlaces ?? 2) + 1))}
                      className="flex flex-1 items-center px-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Decrease decimal places"
                      disabled={decimalPlaces <= 0}
                      onClick={() => setDecimals(Math.max(0, (settingsState.decimalPlaces ?? 2) - 1))}
                      className="flex flex-1 items-center border-t border-slate-200 px-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronDown className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              }
            />

            {toggle('gstinNumber', 'GSTIN Number', { defaultOn: true })}
            {toggle('stopSaleNegativeStock', 'Stop Sale on Negative Stock')}
            {toggle('mergeIdenticalLines', <>Merge identical item &amp; batch lines on save</>)}
            {toggle('blockNewItemsTxn', 'Block New Items from Txn Form')}
            {toggle('blockNewPartiesTxn', 'Block New Parties from Txn Form')}
          </SettingsRows>
        </SettingsSectionCard>

        {/* ---------------------------------------------------------------- More Transactions */}
        <SettingsSectionCard icon={FileStack} title="More Transactions" description="Extra document types available in the menus." flush>
          <SettingsRows>
            {toggle('estimateQuotation', 'Estimate/Quotation', { defaultOn: true })}
            {toggle('proformaInvoice', 'Proforma Invoice', { defaultOn: true })}
            {toggle('salePurchaseOrder', 'Sale/Purchase Order', { defaultOn: true })}
            {toggle('otherIncome', 'Other Income')}
            <SettingsToggleRow
              label="Delivery Challan"
              info={renderInfo('deliveryChallan')}
              checked={settingsState.deliveryChallan !== false}
              onChange={() => handleCheckboxChange('deliveryChallan')}
            >
              {settingsState.deliveryChallan !== false && (
                <>
                  <SettingsToggleRow
                    dense
                    label={<>Goods return on <strong className="font-semibold">Delivery Challan</strong></>}
                    checked={settingsState.goodsReturnDeliveryChallan !== false}
                    onChange={() => handleCheckboxChange('goodsReturnDeliveryChallan')}
                  />
                  <SettingsToggleRow
                    dense
                    label={<>Print amount in <strong className="font-semibold">Delivery Challan</strong></>}
                    checked={!!settingsState.printAmountDeliveryChallan}
                    onChange={() => handleCheckboxChange('printAmountDeliveryChallan')}
                  />
                </>
              )}
            </SettingsToggleRow>
          </SettingsRows>
        </SettingsSectionCard>

        {/* ---------------------------------------------------------------- Multi Firm */}
        <SettingsSectionCard
          icon={Building2}
          title="Multi Firm"
          description="Firms in this account. Select one to make it the active workspace."
          actions={<SettingsToggle aria-label="Multi Firm" checked={settingsState.multiFirmEnabled !== false} onChange={() => handleCheckboxChange('multiFirmEnabled')} />}
        >
          <div className="space-y-2">
            {displayFirms.map((firm) => {
              const active = isCurrentFirm(firm);
              const isSwitching = switchingFirmId === firm.id;
              const isDefault = Boolean(firm.isDefault || firm.defaultFirm);

              return (
                <div
                  key={firm.id || firm.name}
                  onClick={() => !active && handleSwitchFirm(firm)}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                    active
                      ? 'border-brand-purple-border bg-brand-purple-bg/60'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 cursor-pointer'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {isSwitching ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-theme-purple" />
                    ) : (
                      <input
                        type="radio"
                        name="activeFirm"
                        aria-label={`Use ${firm.name}`}
                        checked={active}
                        onChange={() => handleSwitchFirm(firm)}
                        className="h-4 w-4 shrink-0 cursor-pointer"
                      />
                    )}
                    <div className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold text-slate-900">{firm.name}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {isDefault ? 'Primary Active Workspace' : firm.gstin ? `GSTIN: ${firm.gstin}` : firm.legalName || 'Additional Workspace'}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {isDefault ? (
                      <span className="rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-700">DEFAULT</span>
                    ) : active ? (
                      <span className="rounded-md border border-brand-green-border bg-brand-green-bg px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-green-800">ACTIVE</span>
                    ) : null}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onNavigateToEditProfile && active) {
                          onNavigateToEditProfile();
                        } else {
                          setEditingFirm(firm);
                          setFirmManagerOpen(true);
                        }
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                      title="Edit Firm Profile"
                      aria-label={`Edit ${firm.name}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {settingsState.multiFirmEnabled !== false && (
            <button
              type="button"
              onClick={() => {
                setEditingFirm(null);
                setFirmManagerOpen(true);
              }}
              className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-theme-purple/60 text-[13px] font-semibold text-theme-purple transition hover:bg-brand-purple-bg cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add / Manage Additional Firms</span>
            </button>
          )}

          <FirmManagementModal
            isOpen={firmManagerOpen}
            initialFirm={editingFirm}
            onClose={() => {
              setFirmManagerOpen(false);
              setEditingFirm(null);
              fetchAllFirms();
            }}
            onChanged={() => {
              fetchAllFirms();
              refreshMe?.().catch?.(() => {});
            }}
          />
        </SettingsSectionCard>

        {/* ---------------------------------------------------------------- Backup & History */}
        <SettingsSectionCard icon={DatabaseBackup} title="Backup & History" description="Download this firm's settings and keep an audit trail of changes." flush>
          <SettingsRows>
            {toggle('autoBackup', 'Auto Backup')}
            <SettingsRow
              label="Last Backup"
              description={settingsState.lastBackup || 'Never'}
              control={
                <SettingsButton size="sm" variant="soft" icon={Download} loading={isBackupLoading} onClick={handleBackupNow} title="Download this firm's settings">
                  {isBackupLoading ? 'Exporting...' : 'Backup Now'}
                </SettingsButton>
              }
            />
            <SettingsToggleRow
              label="Audit Trail"
              info={renderInfo('auditTrail')}
              checked={settingsState.auditTrail !== false}
              onChange={() => handleCheckboxChange('auditTrail')}
              trailing={
                onNavigateToRoute ? (
                  <SettingsButton size="sm" variant="ghost" className="text-theme-purple" onClick={() => onNavigateToRoute('admin-panel')}>
                    View Logs
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </SettingsButton>
                ) : null
              }
            />
          </SettingsRows>
        </SettingsSectionCard>

        {/* ---------------------------------------------------------------- Stock Transfer Between Godowns */}
        <SettingsSectionCard
          icon={Warehouse}
          title="Stock Transfer Between Godowns"
          description="Manage all your stores/godowns and transfer stock between them to manage inventory more efficiently."
          actions={
            <SettingsButton size="sm" variant="ghost" icon={PlayCircle} onClick={() => setIsVideoModalOpen(true)} title="Watch Walkthrough Guide">
              How it works
            </SettingsButton>
          }
          flush
        >
          <SettingsRows>
            <SettingsToggleRow
              label={<>Godown management &amp; Stock transfer</>}
              info={renderInfo('godownManagement')}
              checked={!!settingsState.godownManagement}
              onChange={() => handleCheckboxChange('godownManagement')}
            />
          </SettingsRows>
        </SettingsSectionCard>

        {/* ---------------------------------------------------------------- Customize Your View */}
        <SettingsSectionCard icon={ZoomIn} title="Customize Your View" description="Resize the Taxzilla screen, making it larger or smaller to fit your preferences.">
          <h4 className="sr-only">Choose Your Screen Zoom/Scale</h4>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex justify-between px-0.5 text-[11px] font-medium text-slate-500 select-none" role="group" aria-label="Zoom levels">
                {zoomLevels.map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setSelectedZoom(z)}
                    aria-pressed={selectedZoom === z}
                    className={`rounded px-0.5 transition cursor-pointer ${selectedZoom === z ? 'font-bold text-theme-purple' : 'hover:text-slate-800'}`}
                  >
                    <span>{z}</span>
                  </button>
                ))}
              </div>
              <input
                type="range"
                min="0"
                max={zoomLevels.length - 1}
                step="1"
                value={currentIndex}
                onChange={handleSliderChange}
                aria-label="Screen zoom"
                aria-valuetext={selectedZoom}
                className="h-1.5 w-full cursor-pointer"
              />
            </div>
            <SettingsButton variant="primary" onClick={handleApplyZoom} className="w-full sm:w-auto">
              Apply
            </SettingsButton>
          </div>
        </SettingsSectionCard>
      </SettingsCardGrid>

      {/* ==================================================================== */}
      {/* MODAL: PASSCODE SETUP MODAL                                          */}
      {/* ==================================================================== */}
      {isPasscodeModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="tz-passcode-title">
          <div className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-5 font-sans shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-purple-bg text-theme-purple">
                  <Lock className="h-4 w-4" />
                </div>
                <h3 id="tz-passcode-title" className="text-sm font-semibold text-slate-900">Set Security Passcode</h3>
              </div>
              <button type="button" onClick={() => setIsPasscodeModalOpen(false)} aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSavePasscode} className="space-y-4">
              <p className="text-xs text-slate-500">Set a 4-digit numeric PIN to protect application access and invoice alterations.</p>

              <div>
                <label htmlFor="tz-new-pin" className="mb-1 block text-xs font-medium text-slate-700">New 4-Digit PIN</label>
                <input
                  id="tz-new-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  placeholder="••••"
                  value={passcodeVal}
                  onChange={(e) => setPasscodeVal(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-center font-mono text-xl font-bold tracking-widest outline-none focus:border-theme-purple focus:ring-2 focus:ring-theme-purple/15"
                />
              </div>

              <div>
                <label htmlFor="tz-confirm-pin" className="mb-1 block text-xs font-medium text-slate-700">Confirm 4-Digit PIN</label>
                <input
                  id="tz-confirm-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  placeholder="••••"
                  value={confirmPasscodeVal}
                  onChange={(e) => setConfirmPasscodeVal(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-center font-mono text-xl font-bold tracking-widest outline-none focus:border-theme-purple focus:ring-2 focus:ring-theme-purple/15"
                />
              </div>

              {passcodeError && <SettingsNotice tone="error">{passcodeError}</SettingsNotice>}

              <SettingsActionButtons
                onCancel={() => setIsPasscodeModalOpen(false)}
                saveType="submit"
                saving={isSavingPasscode}
                saveLabel={isSavingPasscode ? 'Saving…' : 'Save Passcode'}
              />
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: GODOWN MANAGEMENT & STOCK TRANSFER WALKTHROUGH                */}
      {/* ==================================================================== */}
      {isVideoModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="tz-godown-title">
          <div className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 font-sans shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-purple-bg text-theme-purple">
                  <Warehouse className="h-4 w-4" />
                </div>
                <h3 id="tz-godown-title" className="text-sm font-semibold text-slate-900">Godown Management &amp; Stock Transfer</h3>
              </div>
              <button type="button" onClick={() => setIsVideoModalOpen(false)} aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600">
              <div className="rounded-xl border border-brand-purple-border bg-brand-purple-bg p-4">
                <p className="text-[13px] font-semibold text-slate-900">Centralized Inventory &amp; Multi-Store Routing</p>
                <p className="mt-1 leading-5 text-slate-600">
                  Taxzilla enables multi-location stock tracking across main warehouses, retail counters, and distribution hubs with real-time double-entry audit trails.
                </p>
              </div>
              {[
                ['Add Warehouses & Stores', 'Define distinct storage locations, addresses, and supervisors in the Godown Manager.'],
                ['Create Stock Transfer Challans', 'Move inventory between Source Godown and Destination Godown with auto stock deductions.'],
                ['Real-time Stock Reports', 'Review Godown-wise valuation, low stock warnings, and transit history.'],
              ].map(([title, text], i) => (
                <div key={title} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">{i + 1}</div>
                  <div>
                    <h5 className="text-[13px] font-semibold text-slate-900">{title}</h5>
                    <p className="mt-0.5 text-xs leading-5 text-slate-500">{text}</p>
                  </div>
                </div>
              ))}
            </div>

            <SettingsActionButtons
              onCancel={() => setIsVideoModalOpen(false)}
              cancelLabel="Close"
              onSave={
                onNavigateToRoute
                  ? () => {
                      setIsVideoModalOpen(false);
                      onNavigateToRoute('reports');
                    }
                  : undefined
              }
              saveLabel="View Stock Transfer Reports"
            />
          </div>
        </div>
      )}
    </div>
  );
}
