import { Mail, Menu, Phone } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import FirmPicker from './common/FirmPicker';
import FinancialYearPicker from './common/FinancialYearPicker';
import NotificationBell from './common/NotificationBell';

export default function TopHeader({ onNavigate }) {
  const [supportInfo, setSupportInfo] = useState(() => {
    try {
      const saved = localStorage.getItem('taxzilla_platform_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          phone: parsed.supportPhone || '',
          email: parsed.supportEmail || '',
        };
      }
    } catch {}
    return {
      phone: '',
      email: '',
    };
  });

  useEffect(() => {
    const handleBrandingSync = (e) => {
      const data = e?.detail;
      if (data) {
        setSupportInfo({
          phone: data.supportPhone || '',
          email: data.supportEmail || '',
        });
      }
    };
    window.addEventListener('taxzilla_branding_updated', handleBrandingSync);
    return () => window.removeEventListener('taxzilla_branding_updated', handleBrandingSync);
  }, []);

  return (
    <header className="no-print flex items-center justify-between w-full bg-white border-b border-gray-200 px-3 sm:px-4 py-1.5 text-xs text-slate-600 shadow-2xs relative z-40">
      {/* Mobile Menu Button + Support Contacts */}
      <div className="flex items-center gap-2 sm:gap-4">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('taxzilla_toggle_mobile_sidebar'))}
          className="md:hidden p-1.5 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
          title="Toggle Navigation Menu"
        >
          <Menu className="w-4 h-4 text-slate-700" />
        </button>

        {(supportInfo.phone || supportInfo.email) ? (
          <div className="flex items-center gap-2 font-medium">
            <span className="text-slate-500 hidden sm:inline">Support:</span>
            {supportInfo.phone ? (
              <div className="flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-slate-400" />
                <a
                  className="text-[#753c8d] font-semibold hover:underline"
                  href={`tel:${supportInfo.phone.replace(/\s+/g, '')}`}
                >
                  {supportInfo.phone}
                </a>
              </div>
            ) : null}
            {supportInfo.phone && supportInfo.email ? (
              <div className="h-3 w-px bg-slate-200 hidden md:block"></div>
            ) : null}
            {supportInfo.email ? (
              <div className="hidden md:flex items-center gap-1.5 text-[#753c8d] font-semibold hover:underline">
                <Mail className="w-3.5 h-3.5 text-[#85c041]" />
                <a href={`mailto:${supportInfo.email}`}>{supportInfo.email}</a>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Right controls: Notifications + Financial Year Selector + Firm Selector */}
      <div className="flex items-center gap-2 sm:gap-3">
        <NotificationBell onNavigate={onNavigate} />
        <FinancialYearPicker onNavigate={onNavigate} />
        <FirmPicker />
      </div>
    </header>
  );
}
