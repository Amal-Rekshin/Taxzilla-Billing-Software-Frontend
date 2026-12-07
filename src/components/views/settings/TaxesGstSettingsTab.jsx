import { AlertTriangle, BookOpen, CheckCircle, Edit2, Info, Layers, ListChecks, Percent, Play, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import settingsStorage from '../../../utils/settingsStorage';
import {
  SettingsActionButtons,
  SettingsButton,
  SettingsCardGrid,
  SettingsInput,
  SettingsModal,
  SettingsNotice,
  SettingsRows,
  SettingsSectionCard,
  SettingsSelect,
  SettingsToggleRow,
} from './ui/SettingsUI';

export default function TaxesGstSettingsTab({ settingsState = {}, handleCheckboxChange, handleValueChange, showNotification, InfoTag }) {
  const [showTaxList, setShowTaxList] = useState(false);
  const [showTdsVideoModal, setShowTdsVideoModal] = useState(false);

  // Add Modals state
  const [showAddTaxRateModal, setShowAddTaxRateModal] = useState(false);
  const [showAddTaxGroupModal, setShowAddTaxGroupModal] = useState(false);

  // Edit Modals state
  const [editingTaxRate, setEditingTaxRate] = useState(null); // { id, name, rate, category }
  const [editingTaxGroup, setEditingTaxGroup] = useState(null); // { id, name, selectedTaxes: [] }

  // Add Form State
  const [newTaxRate, setNewTaxRate] = useState({ name: '', rate: '', category: 'Other' });
  const [newTaxGroup, setNewTaxGroup] = useState({ name: '', selectedTaxes: [] });

  // Dynamic Lists State initialized from persistent settingsStorage
  const [taxRates, setTaxRates] = useState(() => {
    return settingsStorage.getSetting('taxRatesList', [
      { id: 1, name: 'IGST@0%', rate: '0', category: 'GST' },
      { id: 2, name: 'SGST@0%', rate: '0', category: 'GST' },
      { id: 3, name: 'CGST@0%', rate: '0', category: 'GST' },
      { id: 4, name: 'IGST@0.25%', rate: '0.25', category: 'GST' },
      { id: 5, name: 'SGST@0.125%', rate: '0.125', category: 'GST' },
      { id: 6, name: 'CGST@0.125%', rate: '0.125', category: 'GST' },
      { id: 7, name: 'IGST@3%', rate: '3', category: 'GST' },
      { id: 8, name: 'SGST@1.5%', rate: '1.5', category: 'GST' },
      { id: 9, name: 'CGST@1.5%', rate: '1.5', category: 'GST' },
      { id: 10, name: 'IGST@5%', rate: '5', category: 'GST' },
      { id: 11, name: 'SGST@2.5%', rate: '2.5', category: 'GST' },
      { id: 12, name: 'CGST@2.5%', rate: '2.5', category: 'GST' },
      { id: 13, name: 'IGST@12%', rate: '12', category: 'GST' },
      { id: 14, name: 'SGST@6%', rate: '6', category: 'GST' },
      { id: 15, name: 'CGST@6%', rate: '6', category: 'GST' },
      { id: 16, name: 'IGST@18%', rate: '18', category: 'GST' },
      { id: 17, name: 'SGST@9%', rate: '9', category: 'GST' },
      { id: 18, name: 'CGST@9%', rate: '9', category: 'GST' },
      { id: 19, name: 'IGST@28%', rate: '28', category: 'GST' },
      { id: 20, name: 'SGST@14%', rate: '14', category: 'GST' },
      { id: 21, name: 'CGST@14%', rate: '14', category: 'GST' },
    ]);
  });

  const [taxGroups, setTaxGroups] = useState(() => {
    return settingsStorage.getSetting('taxGroupsList', [
      { id: 1, name: 'GST@0%', sub1: 'SGST@0%', sub2: 'CGST@0%' },
      { id: 2, name: 'GST@0.25%', sub1: 'SGST@0.125%', sub2: 'CGST@0.125%' },
      { id: 3, name: 'GST@3%', sub1: 'SGST@1.5%', sub2: 'CGST@1.5%' },
      { id: 4, name: 'GST@5%', sub1: 'SGST@2.5%', sub2: 'CGST@2.5%' },
      { id: 5, name: 'GST@12%', sub1: 'SGST@6%', sub2: 'CGST@6%' },
      { id: 6, name: 'GST@18%', sub1: 'SGST@9%', sub2: 'CGST@9%' },
      { id: 7, name: 'GST@28%', sub1: 'SGST@14%', sub2: 'CGST@14%' },
      { id: 8, name: 'GST@40%', sub1: 'SGST@20%', sub2: 'CGST@20%' },
    ]);
  });

  // Keep state synchronized with storage updates
  useEffect(() => {
    const unsub = settingsStorage.subscribe((updated) => {
      if (updated.taxRatesList) {
        setTaxRates(updated.taxRatesList);
      }
      if (updated.taxGroupsList) {
        setTaxGroups(updated.taxGroupsList);
      }
    });
    return unsub;
  }, []);

  // Handlers for Add
  const handleSaveTaxRate = (e) => {
    e.preventDefault();
    if (!newTaxRate.name || !newTaxRate.rate) return;
    const rateObj = {
      id: Date.now(),
      name: newTaxRate.name.trim(),
      rate: String(newTaxRate.rate).trim(),
      category: newTaxRate.category || 'Other'
    };
    const updated = [...taxRates, rateObj];
    setTaxRates(updated);
    settingsStorage.updateSetting('taxRatesList', updated);
    setNewTaxRate({ name: '', rate: '', category: 'Other' });
    setShowAddTaxRateModal(false);
    showNotification?.(`Added tax rate ${rateObj.name}`);
  };

  const handleToggleGroupTax = (taxName, isEdit = false) => {
    if (isEdit) {
      setEditingTaxGroup(prev => {
        const exists = prev.selectedTaxes.includes(taxName);
        return {
          ...prev,
          selectedTaxes: exists
            ? prev.selectedTaxes.filter(t => t !== taxName)
            : [...prev.selectedTaxes, taxName]
        };
      });
    } else {
      setNewTaxGroup(prev => {
        const exists = prev.selectedTaxes.includes(taxName);
        return {
          ...prev,
          selectedTaxes: exists
            ? prev.selectedTaxes.filter(t => t !== taxName)
            : [...prev.selectedTaxes, taxName]
        };
      });
    }
  };

  const handleSaveTaxGroup = (e) => {
    e.preventDefault();
    if (!newTaxGroup.name) return;
    const selected = newTaxGroup.selectedTaxes || [];
    const sub1 = selected[0] || 'SGST@0%';
    const sub2 = selected[1] || 'CGST@0%';
    const groupObj = {
      id: Date.now(),
      name: newTaxGroup.name.trim(),
      sub1,
      sub2,
      selectedTaxes: [...selected]
    };
    const updated = [...taxGroups, groupObj];
    setTaxGroups(updated);
    settingsStorage.updateSetting('taxGroupsList', updated);
    setNewTaxGroup({ name: '', selectedTaxes: [] });
    setShowAddTaxGroupModal(false);
    showNotification?.(`Added tax group ${groupObj.name}`);
  };

  // Handlers for Edit
  const handleUpdateTaxRate = (e) => {
    e.preventDefault();
    if (!editingTaxRate || !editingTaxRate.name || !editingTaxRate.rate) return;
    const updated = taxRates.map(t =>
      t.id === editingTaxRate.id
        ? { ...t, name: editingTaxRate.name.trim(), rate: String(editingTaxRate.rate).trim(), category: editingTaxRate.category || 'Other' }
        : t
    );
    setTaxRates(updated);
    settingsStorage.updateSetting('taxRatesList', updated);
    setEditingTaxRate(null);
    showNotification?.(`Updated tax rate ${editingTaxRate.name}`);
  };

  const handleUpdateTaxGroup = (e) => {
    e.preventDefault();
    if (!editingTaxGroup || !editingTaxGroup.name) return;
    const selected = editingTaxGroup.selectedTaxes || [];
    const sub1 = selected[0] || 'SGST@0%';
    const sub2 = selected[1] || 'CGST@0%';
    const updated = taxGroups.map(g =>
      g.id === editingTaxGroup.id ? { ...g, name: editingTaxGroup.name.trim(), sub1, sub2, selectedTaxes: [...selected] } : g
    );
    setTaxGroups(updated);
    settingsStorage.updateSetting('taxGroupsList', updated);
    setEditingTaxGroup(null);
    showNotification?.(`Updated tax group ${editingTaxGroup.name}`);
  };

  const handleDeleteTaxRate = (id) => {
    const item = taxRates.find(t => t.id === id);
    const updated = taxRates.filter(t => t.id !== id);
    setTaxRates(updated);
    settingsStorage.updateSetting('taxRatesList', updated);
    showNotification?.(`Deleted tax rate ${item?.name || ''}`);
  };

  const handleDeleteTaxGroup = (id) => {
    const item = taxGroups.find(g => g.id === id);
    const updated = taxGroups.filter(g => g.id !== id);
    setTaxGroups(updated);
    settingsStorage.updateSetting('taxGroupsList', updated);
    showNotification?.(`Deleted tax group ${item?.name || ''}`);
  };

  const toggle = (key, label, defaultOn, extra = {}) => (
    <SettingsToggleRow key={key} label={label} checked={settingsState[key] ?? defaultOn} onChange={() => handleCheckboxChange(key)} {...extra} />
  );

  /** Shared body of the add/edit tax-group dialogs: group name + multi-select of tax rates. */
  const groupForm = (group, setGroup, isEdit) => (
    <>
      <SettingsInput
        type="text"
        required
        aria-label="Group name"
        placeholder="Enter Group Name"
        value={group.name}
        onChange={(e) => setGroup({ ...group, name: e.target.value })}
      />
      <div>
        <span className="mb-1.5 block text-xs font-medium text-slate-700">Select Taxes</span>
        <div className="tz-scroll max-h-56 space-y-0.5 overflow-y-auto rounded-xl border border-slate-200 p-1.5">
          {taxRates.map((t) => (
            <label key={t.id} className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-[13px] text-slate-800 select-none hover:bg-slate-50">
              <span className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  className="tz-checkbox"
                  checked={group.selectedTaxes.includes(t.name)}
                  onChange={() => handleToggleGroupTax(t.name, isEdit)}
                />
                <span className="font-medium">{t.name}</span>
              </span>
              <span className="text-xs text-slate-500">{t.rate}%</span>
            </label>
          ))}
        </div>
      </div>
    </>
  );

  /** Shared body of the add/edit tax-rate dialogs. */
  const rateForm = (rate, setRate) => (
    <>
      <SettingsInput type="text" required aria-label="Tax name" placeholder="Tax Name" value={rate.name} onChange={(e) => setRate({ ...rate, name: e.target.value })} />
      <div className="flex gap-3">
        <SettingsInput type="text" required aria-label="Rate" placeholder="Rate" value={rate.rate} onChange={(e) => setRate({ ...rate, rate: e.target.value })} className="w-1/2" />
        <SettingsSelect aria-label="Tax category" wrapperClassName="w-1/2" value={rate.category || 'Other'} onChange={(e) => setRate({ ...rate, category: e.target.value })}>
          <option value="Other">Other</option>
          <option value="GST">GST</option>
          <option value="Cess">Cess</option>
        </SettingsSelect>
      </div>
    </>
  );

  const iconButton = (title, Icon, onClick, danger = false) => (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition cursor-pointer ${danger ? 'hover:bg-rose-50 hover:text-rose-600' : 'hover:bg-slate-100 hover:text-theme-purple'}`}
    >
      <Icon className="h-3.5 w-3.5" />
    </button>
  );

  return (
    <div className="font-sans text-xs text-slate-700">
      <SettingsCardGrid>
        {/* GST settings */}
        <SettingsSectionCard icon={Percent} title="GST Settings" description="Taxes applied on this firm's transactions." flush>
          <SettingsRows>
            {toggle('enableGst', 'Enable GST', true)}
            {toggle('enableHsnSac', 'Enable HSN/SAC Code', true)}
            {toggle('additionalCess', 'Additional Cess On Item', false)}
            {toggle('reverseCharge', 'Reverse Charge', false)}
            {toggle('enablePlaceOfSupply', 'Enable Place of Supply', true)}
            {toggle('compositeScheme', 'Composite Scheme', false)}
            {toggle('enableTcs', 'Enable TCS', false)}
            {toggle('enableTds', 'Enable TDS', false)}
          </SettingsRows>
          {(settingsState.enableGst === false || (settingsState.compositeScheme && settingsState.enableGst !== false)) && (
            <div className="space-y-2 px-4 pb-4 sm:px-5">
              {settingsState.enableGst === false && (
                <SettingsNotice tone="warning" icon={AlertTriangle}>
                  <b>GST Disabled</b>: Transactions will be processed as non-GST bills.
                </SettingsNotice>
              )}
              {settingsState.compositeScheme && settingsState.enableGst !== false && (
                <SettingsNotice tone="info" icon={Info}>
                  <b>Composite Scheme Active</b>: Invoices are issued under composition levy (ITC cannot be claimed).
                </SettingsNotice>
              )}
            </div>
          )}
        </SettingsSectionCard>

        {/* Tax list entry point */}
        <SettingsSectionCard icon={ListChecks} title="Tax List" description="Rates offered on items and transactions, and groups that combine them (e.g. CGST + SGST).">
          <button
            type="button"
            onClick={() => setShowTaxList(!showTaxList)}
            aria-expanded={showTaxList}
            className="flex h-11 w-full items-center justify-between rounded-xl border border-slate-200 px-3 text-left text-[13px] font-semibold text-slate-800 transition hover:bg-slate-50 cursor-pointer"
          >
            <span>
              {showTaxList ? 'Hide Tax List' : 'Tax List'} <span className="font-normal text-slate-400">{showTaxList ? '<' : '>'}</span>
            </span>
            <span className="text-xs font-normal text-slate-500">
              {taxRates.length} rates · {taxGroups.length} groups
            </span>
          </button>
        </SettingsSectionCard>

        {showTaxList && (
          <>
            {/* Tax rates */}
            <SettingsSectionCard
              icon={Percent}
              title="Tax Rates"
              actions={<SettingsButton size="sm" variant="soft" icon={Plus} onClick={() => setShowAddTaxRateModal(true)} title="Add Tax Rate" aria-label="Add Tax Rate">Add</SettingsButton>}
              flush
            >
              <div className="tz-scroll max-h-[60vh] divide-y divide-slate-100 overflow-y-auto border-t border-slate-100">
                {taxRates.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 px-4 py-2 text-[13px] sm:px-5">
                    <span className="min-w-0 truncate font-medium text-slate-700">{t.name}</span>
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="mr-2 font-semibold text-slate-800">{t.rate}</span>
                      {iconButton('Edit Tax Rate', Edit2, () => setEditingTaxRate({ id: t.id, name: t.name, rate: t.rate, category: 'Other' }))}
                      {iconButton('Delete Tax Rate', Trash2, () => handleDeleteTaxRate(t.id), true)}
                    </div>
                  </div>
                ))}
              </div>
            </SettingsSectionCard>

            {/* Tax groups */}
            <SettingsSectionCard
              icon={Layers}
              title="Tax Group"
              actions={<SettingsButton size="sm" variant="soft" icon={Plus} onClick={() => setShowAddTaxGroupModal(true)} title="Add Tax Group" aria-label="Add Tax Group">Add</SettingsButton>}
              flush
            >
              <div className="tz-scroll max-h-[60vh] divide-y divide-slate-100 overflow-y-auto border-t border-slate-100">
                {taxGroups.map((g) => {
                  const subTaxes = g.selectedTaxes?.length ? g.selectedTaxes : [g.sub1, g.sub2].filter(Boolean);
                  return (
                    <div key={g.id} className="space-y-1.5 px-4 py-2.5 sm:px-5">
                      <div className="flex items-center justify-between gap-2 text-[13px] font-semibold text-slate-800">
                        <span className="min-w-0 truncate">{g.name}</span>
                        <div className="flex shrink-0 items-center gap-1">
                          {iconButton('Edit Tax Group', Edit2, () => setEditingTaxGroup({ id: g.id, name: g.name, selectedTaxes: [...subTaxes] }))}
                          {iconButton('Delete Tax Group', Trash2, () => handleDeleteTaxGroup(g.id), true)}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-theme-purple">
                        {subTaxes.map((sub, idx) => (
                          <span key={idx} className="rounded-md border border-brand-purple-border bg-brand-purple-bg px-1.5 py-0.5">
                            {sub}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </SettingsSectionCard>
          </>
        )}
      </SettingsCardGrid>

      {/* Modal 1: Add Tax Rate */}
      {showAddTaxRateModal && (
        <SettingsModal icon={Percent} title="Add Tax Rate" size="sm" onClose={() => setShowAddTaxRateModal(false)}>
          <form onSubmit={handleSaveTaxRate} className="space-y-4">
            {rateForm(newTaxRate, setNewTaxRate)}
            <SettingsActionButtons onCancel={() => setShowAddTaxRateModal(false)} saveType="submit" saveLabel="Save" />
          </form>
        </SettingsModal>
      )}

      {/* Modal 2: Edit Tax Rate */}
      {editingTaxRate && (
        <SettingsModal icon={Percent} title="Edit Tax Rate" size="sm" onClose={() => setEditingTaxRate(null)}>
          <form onSubmit={handleUpdateTaxRate} className="space-y-4">
            {rateForm(editingTaxRate, setEditingTaxRate)}
            <SettingsActionButtons onCancel={() => setEditingTaxRate(null)} saveType="submit" saveLabel="Save" />
          </form>
        </SettingsModal>
      )}

      {/* Modal 3: Add Tax Group */}
      {showAddTaxGroupModal && (
        <SettingsModal icon={Layers} title="Add Tax Group" size="sm" onClose={() => setShowAddTaxGroupModal(false)}>
          <form onSubmit={handleSaveTaxGroup} className="space-y-3">
            {groupForm(newTaxGroup, setNewTaxGroup, false)}
            <SettingsActionButtons onCancel={() => setShowAddTaxGroupModal(false)} saveType="submit" saveLabel="Save" />
          </form>
        </SettingsModal>
      )}

      {/* Modal 4: Edit Tax Group */}
      {editingTaxGroup && (
        <SettingsModal icon={Layers} title="Edit Tax Group" size="sm" onClose={() => setEditingTaxGroup(null)}>
          <form onSubmit={handleUpdateTaxGroup} className="space-y-3">
            {groupForm(editingTaxGroup, setEditingTaxGroup, true)}
            <SettingsActionButtons onCancel={() => setEditingTaxGroup(null)} saveType="submit" saveLabel="Save" />
          </form>
        </SettingsModal>
      )}

      {/* Modal 5: TDS Tutorial & Workflow Guide Modal */}
      {/* {showTdsVideoModal && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-200"
          onClick={() => setShowTdsVideoModal(false)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >

            <div className="px-5 py-3.5 bg-gradient-to-r from-slate-900 via-purple-950 to-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-full bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
                  <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">TDS Setup & Workflow Tutorial</h3>
                  <p className="text-[10px] text-slate-300">Tax Deducted at Source in Taxzilla Billing</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTdsVideoModal(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>


            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">

              <div className="relative rounded-xl overflow-hidden bg-slate-900 aspect-video flex flex-col items-center justify-center text-white border border-slate-800 shadow-inner group">
                <div className="w-16 h-16 rounded-full bg-rose-600/90 text-white flex items-center justify-center shadow-lg group-hover:scale-110 group-hover:bg-rose-500 transition-all cursor-pointer">
                  <Play className="w-7 h-7 fill-current ml-1" />
                </div>
                <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-slate-300 bg-slate-950/70 px-3 py-1.5 rounded-lg backdrop-blur-xs">
                  <span className="font-semibold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                    Mastering TDS & TCS Deductions (Duration: 3:45)
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">1080p HD</span>
                </div>
              </div>


              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-sky-600" />
                  Key TDS Sections Supported in Taxzilla
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="font-bold text-slate-800">Section 194Q - Purchase of Goods</div>
                    <div className="text-slate-600 text-[11px] mt-0.5">Rate: <span className="font-bold text-purple-700">0.1%</span> (Turnover &gt; ₹10 Cr, purchases &gt; ₹50L)</div>
                  </div>
                  <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="font-bold text-slate-800">Section 194C - Contractor Payments</div>
                    <div className="text-slate-600 text-[11px] mt-0.5">Rate: <span className="font-bold text-purple-700">1%</span> (Individuals/HUF) / <span className="font-bold text-purple-700">2%</span> (Others)</div>
                  </div>
                  <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="font-bold text-slate-800">Section 194J - Professional / Tech Fees</div>
                    <div className="text-slate-600 text-[11px] mt-0.5">Rate: <span className="font-bold text-purple-700">10%</span> (Professional) / <span className="font-bold text-purple-700">2%</span> (Tech Services)</div>
                  </div>
                  <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
                    <div className="font-bold text-slate-800">Section 194I - Rent Payments</div>
                    <div className="text-slate-600 text-[11px] mt-0.5">Rate: <span className="font-bold text-purple-700">10%</span> (Land/Building) / <span className="font-bold text-purple-700">2%</span> (Plant/Machinery)</div>
                  </div>
                </div>
              </div>


              <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg space-y-1.5 text-xs text-slate-700">
                <div className="font-bold text-sky-900 flex items-center gap-1.5">
                  <CheckCircle className="w-3.5 h-3.5 text-sky-600" />
                  How TDS Works in Taxzilla Billing:
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-600 pl-1">
                  <li>Check <b>Enable TDS</b> on this screen to activate TDS tracking across transactions.</li>
                  <li>When creating a Purchase Bill or Expense voucher, select the applicable TDS section.</li>
                  <li>Taxzilla calculates the net payable to vendor and routes the withheld tax to your <b>TDS Payable Report</b>.</li>
                </ol>
              </div>
            </div>


            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <span className="text-[11px] text-slate-500 font-medium flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Compliant with Indian Income Tax Act regulations
              </span>
              <button
                type="button"
                onClick={() => setShowTdsVideoModal(false)}
                className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-lg transition cursor-pointer"
              >
                Close Guide
              </button>
            </div>
          </div>
        </div>
      )} */}
    </div>
  );
}
