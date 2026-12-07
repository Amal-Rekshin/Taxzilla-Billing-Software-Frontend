import { Info, Settings, X } from 'lucide-react';

export default function PartySettingsDrawer({
  isOpen,
  onClose,
  partySettings,
  togglePartySetting,
  setPartySettings,
  onNavigateToSettings,
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-2xs transition-opacity duration-300"
        onClick={onClose}
      />

      {/* Drawer Content */}
      <div className="relative w-full max-w-sm sm:max-w-md bg-white h-full shadow-2xl flex flex-col z-50 animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-white">
          <h2 className="text-sm font-bold text-slate-800">Party Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-50 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-6 text-xs">
          {/* General Section */}
          <div>
            <div className="bg-slate-50 text-slate-600 font-semibold px-3 py-1.5 rounded text-[11px] mb-3 uppercase tracking-wider">
              General
            </div>

            <div className="space-y-4">
              {/* Party Grouping */}
              <label className="flex items-center justify-between cursor-pointer group">
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={partySettings.partyGrouping}
                    onChange={() => togglePartySetting('partyGrouping')}
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 border-slate-300 focus:ring-0 cursor-pointer"
                  />
                  <span className="font-semibold text-slate-800 group-hover:text-blue-600 transition">
                    Party Grouping
                  </span>
                  <Info className="w-3.5 h-3.5 text-slate-400" />
                </div>
              </label>

              {/* Shipping Address */}
              <label className="flex items-center justify-between cursor-pointer group">
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={partySettings.shippingAddress}
                    onChange={() => togglePartySetting('shippingAddress')}
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 border-slate-300 focus:ring-0 cursor-pointer"
                  />
                  <span className="font-semibold text-slate-800 group-hover:text-blue-600 transition">
                    Shipping Address
                  </span>
                  <Info className="w-3.5 h-3.5 text-slate-400" />
                </div>
              </label>

              {/* Print Shipping Address */}
              <label className="flex items-center justify-between cursor-pointer group">
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={partySettings.printShippingAddress}
                    onChange={() => togglePartySetting('printShippingAddress')}
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 border-slate-300 focus:ring-0 cursor-pointer"
                  />
                  <span className="font-semibold text-slate-800 group-hover:text-blue-600 transition">
                    Print Shipping Address
                  </span>
                  <Info className="w-3.5 h-3.5 text-slate-400" />
                </div>
              </label>

              {/* Manage Party Status */}
              <label className="flex items-center justify-between cursor-pointer group">
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={partySettings.managePartyStatus}
                    onChange={() => togglePartySetting('managePartyStatus')}
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 border-slate-300 focus:ring-0 cursor-pointer"
                  />
                  <span className="font-semibold text-slate-800 group-hover:text-blue-600 transition">
                    Manage Party Status
                  </span>
                  <Info className="w-3.5 h-3.5 text-slate-400" />
                </div>
              </label>

              {/* Enable Payment Reminder */}
              <div className="space-y-2">
                <label className="flex items-center justify-between cursor-pointer group">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={partySettings.enablePaymentReminder}
                      onChange={() => togglePartySetting('enablePaymentReminder')}
                      className="w-4 h-4 rounded text-blue-600 accent-blue-600 border-slate-300 focus:ring-0 cursor-pointer"
                    />
                    <span className="font-semibold text-slate-800 group-hover:text-blue-600 transition">
                      Enable Payment Reminder
                    </span>
                    <Info className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </label>

                {partySettings.enablePaymentReminder && (
                  <div className="pl-6 pt-1 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-slate-600 text-xs">
                      <span>Remind me for payment due in</span>
                      <Info className="w-3 h-3 text-slate-400" />
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="0"
                        value={partySettings.remindDueDays}
                        onChange={(e) =>
                          setPartySettings({ ...partySettings, remindDueDays: e.target.value })
                        }
                        className="w-16 border border-slate-300 rounded px-2.5 py-1 text-center font-semibold text-slate-800 outline-none focus:border-blue-500"
                      />
                      <span className="text-slate-500 font-medium">(Days)</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Additional fields Section */}
          <div>
            <div className="bg-slate-50 text-slate-600 font-semibold px-3 py-1.5 rounded text-[11px] mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5 uppercase tracking-wider">
                <span>Additional fields</span>
                <Info className="w-3.5 h-3.5 text-slate-400" />
              </div>
            </div>

            <div className="space-y-4">
              {/* Additional Field 1 */}
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={partySettings.field1_enabled}
                    onChange={() => togglePartySetting('field1_enabled')}
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 border-slate-300 focus:ring-0 cursor-pointer"
                  />
                  <span className="font-medium text-slate-700">Additional Field 1</span>
                </label>
                <div className="pl-6 space-y-1">
                  <input
                    type="text"
                    placeholder="Enter Field Name"
                    value={partySettings.field1_name}
                    onChange={(e) =>
                      setPartySettings({ ...partySettings, field1_name: e.target.value })
                    }
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500 placeholder:text-slate-400 bg-slate-50/50"
                  />
                  <div className="flex items-center justify-end gap-2 text-[11px] text-slate-500 pt-1">
                    <span>Show In Print</span>
                    <input
                      type="checkbox"
                      checked={partySettings.field1_print}
                      onChange={() => togglePartySetting('field1_print')}
                      className="w-3.5 h-3.5 rounded text-blue-600 accent-blue-600 border-slate-300 cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* Additional Field 2 */}
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={partySettings.field2_enabled}
                    onChange={() => togglePartySetting('field2_enabled')}
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 border-slate-300 focus:ring-0 cursor-pointer"
                  />
                  <span className="font-medium text-slate-700">Additional Field 2</span>
                </label>
                <div className="pl-6 space-y-1">
                  <input
                    type="text"
                    placeholder="Enter Field Name"
                    value={partySettings.field2_name}
                    onChange={(e) =>
                      setPartySettings({ ...partySettings, field2_name: e.target.value })
                    }
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500 placeholder:text-slate-400 bg-slate-50/50"
                  />
                  <div className="flex items-center justify-end gap-2 text-[11px] text-slate-500 pt-1">
                    <span>Show In Print</span>
                    <input
                      type="checkbox"
                      checked={partySettings.field2_print}
                      onChange={() => togglePartySetting('field2_print')}
                      className="w-3.5 h-3.5 rounded text-blue-600 accent-blue-600 border-slate-300 cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* Additional Field 3 */}
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={partySettings.field3_enabled}
                    onChange={() => togglePartySetting('field3_enabled')}
                    className="w-4 h-4 rounded text-blue-600 accent-blue-600 border-slate-300 focus:ring-0 cursor-pointer"
                  />
                  <span className="font-medium text-slate-700">Additional Field 3</span>
                </label>
                <div className="pl-6 space-y-1">
                  <input
                    type="text"
                    placeholder="Enter Field Name"
                    value={partySettings.field3_name}
                    onChange={(e) =>
                      setPartySettings({ ...partySettings, field3_name: e.target.value })
                    }
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500 placeholder:text-slate-400 bg-slate-50/50"
                  />
                  <div className="flex items-center justify-end gap-2 text-[11px] text-slate-500 pt-1">
                    <span>Show In Print</span>
                    <input
                      type="checkbox"
                      checked={partySettings.field3_print}
                      onChange={() => togglePartySetting('field3_print')}
                      className="w-3.5 h-3.5 rounded text-blue-600 accent-blue-600 border-slate-300 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer with More Settings button */}
        <div className="px-6 py-4 border-t border-slate-100 bg-white flex items-center justify-center">
          <button
            type="button"
            onClick={() => {
              onClose?.();
              onNavigateToSettings?.();
            }}
            className="flex items-center gap-2 text-slate-700 hover:text-slate-900 font-bold text-xs py-1.5 px-4 rounded-lg hover:bg-slate-50 transition cursor-pointer"
          >
            <Settings className="w-4 h-4 text-slate-500" />
            <span>More Settings</span>
          </button>
        </div>
      </div>
    </div>
  );
}
