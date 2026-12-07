import { CheckCircle2, Coins, Globe, Trash2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import settingsStorage from '../../../utils/settingsStorage';
import {
  SettingsActionButtons,
  SettingsButton,
  SettingsInput,
  SettingsModal,
  SettingsRows,
  SettingsSectionCard,
  SettingsToggleRow,
} from './ui/SettingsUI';

export default function MultiCurrencySettingsTab({
  settingsState = {},
  handleCheckboxChange,
  handleValueChange,
  showNotification,
  InfoTag,
}) {
  const [currencies, setCurrencies] = useState(() => settingsStorage.getCurrencies());
  const [liveExchangeRate, setLiveExchangeRate] = useState(
    settingsState.liveExchangeRate ?? settingsStorage.getSetting('liveExchangeRate') ?? false
  );
  const [showAddModal, setShowAddModal] = useState(false);
  const [currencyName, setCurrencyName] = useState('');
  const [currencySymbol, setCurrencySymbol] = useState('');
  const [exchangeRate, setExchangeRate] = useState('1.0');
  const [effectiveDate, setEffectiveDate] = useState(() => {
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const yyyy = today.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  });

  useEffect(() => {
    const unsubscribe = settingsStorage.subscribe((updated) => {
      if (Array.isArray(updated.currencies)) {
        setCurrencies(updated.currencies);
      }
      if (updated.liveExchangeRate !== undefined) {
        setLiveExchangeRate(updated.liveExchangeRate);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (settingsState.liveExchangeRate !== undefined) {
      setLiveExchangeRate(settingsState.liveExchangeRate);
    }
  }, [settingsState.liveExchangeRate]);

  const handleAddCurrency = (e) => {
    e.preventDefault();
    if (!currencyName.trim() || !currencySymbol.trim()) return;

    const rateNum = parseFloat(exchangeRate) || 1.0;
    const newCurr = {
      name: currencyName.trim(),
      symbol: currencySymbol.trim(),
      exchangeRate: rateNum.toFixed(2),
      setDate: effectiveDate || new Date().toLocaleDateString('en-GB'),
      isBase: currencies.length === 0,
    };

    settingsStorage.addCurrency(newCurr);
    setCurrencies(settingsStorage.getCurrencies());
    setCurrencyName('');
    setCurrencySymbol('');
    setExchangeRate('1.0');
    setShowAddModal(false);

    if (showNotification) {
      showNotification(`Currency ${newCurr.name} (${newCurr.symbol}) added`);
    }
  };

  const handleDeleteCurrency = (id) => {
    const target = currencies.find((c) => String(c.id) === String(id));
    settingsStorage.deleteCurrency(id);
    setCurrencies(settingsStorage.getCurrencies());
    if (showNotification) {
      showNotification(`Currency ${target ? target.name : ''} removed`);
    }
  };

  const handleSetBase = (id) => {
    const target = currencies.find((c) => String(c.id) === String(id));
    settingsStorage.setBaseCurrency(id);
    setCurrencies(settingsStorage.getCurrencies());
    if (showNotification) {
      showNotification(`${target ? target.name : 'Currency'} set as Primary Base currency`);
    }
  };

  const baseCurrency = currencies.find((c) => c.isBase) || { symbol: '₹', name: 'Indian Rupee' };

  const rateText = (c) => `1 ${c.symbol} = ${c.isBase ? '1.00 (Base)' : `${baseCurrency.symbol} ${Number(c.exchangeRate).toFixed(2)}`}`;
  const baseCell = (c) =>
    c.isBase ? (
      <span className="inline-flex items-center gap-1 rounded-full border border-brand-green-border bg-brand-green-bg px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-green-800">
        <CheckCircle2 className="h-3 w-3" />
        <span>PRIMARY BASE</span>
      </span>
    ) : (
      <SettingsButton size="sm" variant="ghost" onClick={() => handleSetBase(c.id)}>
        Make Base
      </SettingsButton>
    );
  const deleteButton = (c) =>
    !c.isBase ? (
      <button
        type="button"
        onClick={() => handleDeleteCurrency(c.id)}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
        title="Remove Currency"
        aria-label={`Remove ${c.name}`}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    ) : null;
  const symbolBadge = (c) => (
    <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 px-1.5 font-mono text-[11px] font-semibold text-slate-700">{c.symbol}</span>
  );

  return (
    <div className="flex flex-col gap-4 font-sans">
      <SettingsSectionCard
        icon={Globe}
        title="Multi-Currency Management"
        description="Invoice international clients, accept foreign currency payments, and convert balances using live or custom exchange rates."
        actions={
          <SettingsButton variant="primary" size="sm" onClick={() => setShowAddModal(true)}>
            + Add New Currency
          </SettingsButton>
        }
        flush
      >

      </SettingsSectionCard>

      <SettingsSectionCard icon={Coins} title="Currencies" description="Exchange rates are stored against the base currency." flush>
        <div className="@container/cur">
          {/* Narrow: one row per currency */}
          <ul className="divide-y divide-slate-100 border-t border-slate-100 @2xl/cur:hidden">
            {currencies.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                {symbolBadge(c)}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-slate-800">{c.name}</p>
                  <p className="font-mono text-xs leading-5 text-slate-500">
                    {rateText(c)} · {c.setDate}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {baseCell(c)}
                  {deleteButton(c)}
                </div>
              </li>
            ))}
          </ul>

          {/* Wide: table */}
          <div className="hidden overflow-x-auto @2xl/cur:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-y border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-2.5">Currency Name</th>
                  <th className="px-4 py-2.5">Symbol</th>
                  <th className="px-4 py-2.5">Exchange Rate (vs Base)</th>
                  <th className="px-4 py-2.5">Effective Date</th>
                  <th className="px-4 py-2.5 text-center">Base Currency</th>
                  <th className="px-5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {currencies.map((c) => (
                  <tr key={c.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        {symbolBadge(c)}
                        <span className="text-[13px] font-semibold text-slate-800">{c.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-theme-purple">{c.symbol}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-700">{rateText(c)}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{c.setDate}</td>
                    <td className="px-4 py-3 text-center">{baseCell(c)}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end">{deleteButton(c)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {currencies.length === 0 && (
            <div className="space-y-3 p-10 text-center">
              <Globe className="mx-auto h-10 w-10 text-slate-300" />
              <div className="text-[13px] font-semibold text-slate-700">No additional currencies configured</div>
              <p className="text-xs text-slate-500">Click below to add international trading currencies.</p>
              <SettingsButton variant="primary" onClick={() => setShowAddModal(true)}>
                + Add Currency
              </SettingsButton>
            </div>
          )}
        </div>
      </SettingsSectionCard>

      {/* Modal: Add New Currency */}
      {showAddModal && (
        <SettingsModal icon={Globe} title="Add International Currency" onClose={() => setShowAddModal(false)}>
          <form onSubmit={handleAddCurrency} className="space-y-3.5">
            <div>
              <label htmlFor="tz-cur-name" className="mb-1 block text-xs font-medium text-slate-700">
                Currency Name
              </label>
              <SettingsInput id="tz-cur-name" type="text" placeholder="e.g. Australian Dollar, Singapore Dollar" value={currencyName} onChange={(e) => setCurrencyName(e.target.value)} required />
            </div>
            <div>
              <label htmlFor="tz-cur-symbol" className="mb-1 block text-xs font-medium text-slate-700">
                Currency Symbol
              </label>
              <SettingsInput id="tz-cur-symbol" type="text" placeholder="e.g. $, €, £, AUD, SGD, JPY" value={currencySymbol} onChange={(e) => setCurrencySymbol(e.target.value)} className="font-mono" required />
            </div>
            <div>
              <label htmlFor="tz-cur-rate" className="mb-1 block text-xs font-medium text-slate-700">
                Conversion Exchange Rate (to Base {baseCurrency.symbol})
              </label>
              <SettingsInput id="tz-cur-rate" type="number" step="0.01" min="0.01" placeholder="e.g. 86.40" value={exchangeRate} onChange={(e) => setExchangeRate(e.target.value)} className="font-mono" required />
            </div>
            <div>
              <label htmlFor="tz-cur-date" className="mb-1 block text-xs font-medium text-slate-700">
                Effective Date
              </label>
              <SettingsInput id="tz-cur-date" type="text" placeholder="DD/MM/YYYY" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} className="font-mono" required />
            </div>
            <SettingsActionButtons onCancel={() => setShowAddModal(false)} saveType="submit" saveLabel="Add Currency" />
          </form>
        </SettingsModal>
      )}
    </div>
  );
}
