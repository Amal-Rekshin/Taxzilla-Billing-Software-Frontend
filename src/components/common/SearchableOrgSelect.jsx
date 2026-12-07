import {
  Building,
  Check,
  ChevronDown,
  Globe,
  Search,
  X
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * Reusable Searchable Dropdown for Organizations / Accounts.
 * Supports fast live filtering by org name, org code, and admin email.
 * Taxzilla Brand Colors: Purple (#753C8D), Green (#85C041).
 */
export default function SearchableOrgSelect({
  value,
  onChange,
  admins = [],
  allowAll = false,
  allLabel = 'All Organizations (Global Scope)',
  placeholder = 'Select Organization Space...',
  label = null,
  disabled = false,
  required = false,
  className = '',
  triggerClassName = '',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);
  const listRef = useRef(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Autofocus search input when opened
  useEffect(() => {
    if (isOpen) {
      setSearchQuery('');
      setHighlightedIndex(0);
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  // Find currently selected organization object
  const selectedOrg = useMemo(() => {
    if (!value) return null;
    return admins.find(
      (adm) =>
        (adm.orgId || adm.id) === value ||
        adm.orgCode === value ||
        `(${adm.orgCode})` === value
    );
  }, [admins, value]);

  // Filter organizations by search query
  const filteredAdmins = useMemo(() => {
    if (!searchQuery.trim()) return admins;
    const q = searchQuery.toLowerCase().trim();
    return admins.filter((adm) => {
      const name = (adm.orgName || '').toLowerCase();
      const code = (adm.orgCode || '').toLowerCase();
      const email = (adm.adminEmail || '').toLowerCase();
      const adminName = (adm.adminName || '').toLowerCase();
      return (
        name.includes(q) ||
        code.includes(q) ||
        email.includes(q) ||
        adminName.includes(q)
      );
    });
  }, [admins, searchQuery]);

  // Keyboard navigation
  const handleKeyDown = (e) => {
    if (!isOpen) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    const totalOptions = filteredAdmins.length + (allowAll ? 1 : 0);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % totalOptions);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev - 1 + totalOptions) % totalOptions);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (allowAll && highlightedIndex === 0) {
        handleSelect('');
      } else {
        const adminIndex = allowAll ? highlightedIndex - 1 : highlightedIndex;
        if (filteredAdmins[adminIndex]) {
          const selected = filteredAdmins[adminIndex];
          handleSelect(selected.orgId || selected.id);
        }
      }
    }
  };

  const handleSelect = (orgId) => {
    onChange(orgId);
    setIsOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange('');
  };

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      {label && (
        <label className="block text-[10px] font-bold uppercase text-slate-400 tracking-wider mb-1 flex items-center gap-1">
          <Building className="w-3 h-3 text-[#753C8D]" />
          <span>{label}</span>
          {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      {/* Hidden input for HTML form validation if required */}
      {required && (
        <input
          type="text"
          className="sr-only"
          tabIndex={-1}
          required={required}
          value={value || ''}
          onChange={() => {}}
        />
      )}

      {/* Main Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`w-full min-h-[38px] px-3 py-1.5 text-xs font-semibold border rounded-xl flex items-center justify-between text-left transition-all bg-white cursor-pointer ${
          isOpen
            ? 'border-[#753C8D] ring-2 ring-[#753C8D]/20 shadow-xs'
            : 'border-slate-200 hover:border-slate-300 shadow-2xs'
        } ${disabled ? 'opacity-50 cursor-not-allowed bg-slate-50' : ''} ${triggerClassName}`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1 pr-1">
          {value ? (
            <div className="w-6 h-6 rounded-lg bg-[#753C8D]/10 text-[#753C8D] flex items-center justify-center shrink-0 border border-[#753C8D]/20">
              <Building className="w-3.5 h-3.5" />
            </div>
          ) : allowAll ? (
            <div className="w-6 h-6 rounded-lg bg-[#85C041]/10 text-[#5a8c24] flex items-center justify-center shrink-0 border border-[#85C041]/30">
              <Globe className="w-3.5 h-3.5" />
            </div>
          ) : (
            <Building className="w-4 h-4 text-slate-400 shrink-0" />
          )}

          {selectedOrg ? (
            <div className="flex items-center gap-2 min-w-0 truncate">
              <span className="font-bold text-slate-900 truncate">
                {selectedOrg.orgName}
              </span>
              <span className="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-purple-50 text-[#753C8D] border border-purple-200 shrink-0">
                {selectedOrg.orgCode}
              </span>
              {selectedOrg.totalUsers !== undefined && (
                <span className="text-[11px] text-slate-400 shrink-0 hidden sm:inline">
                  ({selectedOrg.totalUsers} {selectedOrg.totalUsers === 1 ? 'user' : 'users'})
                </span>
              )}
            </div>
          ) : allowAll && value === '' ? (
            <span className="font-semibold text-slate-800 truncate">{allLabel}</span>
          ) : (
            <span className="text-slate-400 truncate">{placeholder}</span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 ml-1">
          {value && (
            <span
              role="button"
              tabIndex={0}
              onClick={handleClear}
              className="p-1 text-slate-400 hover:text-slate-600 rounded-md transition hover:bg-slate-100 cursor-pointer"
              title="Clear selection"
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-[#753C8D]' : ''
            }`}
          />
        </div>
      </button>

      {/* Popover Dropdown with Search */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Search Box */}
          <div className="p-2.5 border-b border-slate-100 bg-slate-50/80">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setHighlightedIndex(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Search by organization name, code, or admin..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#753C8D] focus:ring-1 focus:ring-[#753C8D] transition text-slate-800"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Options List */}
          <div
            ref={listRef}
            className="max-h-60 overflow-y-auto divide-y divide-slate-50 text-xs"
          >
            {/* "All Organizations" Option if allowed */}
            {allowAll && (!searchQuery.trim() || allLabel.toLowerCase().includes(searchQuery.toLowerCase())) && (
              <div
                onClick={() => handleSelect('')}
                className={`px-3 py-2.5 flex items-center justify-between cursor-pointer transition ${
                  value === ''
                    ? 'bg-[#85C041]/10 text-slate-900 font-bold'
                    : highlightedIndex === 0
                    ? 'bg-slate-50'
                    : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                      value === ''
                        ? 'bg-[#85C041] text-white border-[#85C041]'
                        : 'bg-slate-100 text-slate-500 border-slate-200'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">{allLabel}</div>
                    <div className="text-[10px] text-slate-400 font-medium">Platform-wide multi-tenant scope</div>
                  </div>
                </div>

                {value === '' && (
                  <Check className="w-4 h-4 text-[#85C041] shrink-0" />
                )}
              </div>
            )}

            {/* Matching Organizations */}
            {filteredAdmins.length === 0 ? (
              <div className="p-6 text-center">
                <Building className="w-8 h-8 text-slate-300 mx-auto mb-1.5" />
                <p className="text-xs font-bold text-slate-700">No organizations found</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Try searching with a different name or code</p>
              </div>
            ) : (
              filteredAdmins.map((adm, idx) => {
                const orgId = adm.orgId || adm.id;
                const isSelected = value === orgId;
                const itemIndex = allowAll ? idx + 1 : idx;
                const isHighlighted = highlightedIndex === itemIndex;

                return (
                  <div
                    key={orgId}
                    onClick={() => handleSelect(orgId)}
                    onMouseEnter={() => setHighlightedIndex(itemIndex)}
                    className={`px-3 py-2 flex items-center justify-between cursor-pointer transition ${
                      isSelected
                        ? 'bg-[#753C8D]/10 text-slate-900 font-semibold'
                        : isHighlighted
                        ? 'bg-purple-50/40 text-slate-900'
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-2">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                          isSelected
                            ? 'bg-[#753C8D] text-white border-[#753C8D]'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        <Building className="w-3.5 h-3.5" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 truncate">
                            {adm.orgName}
                          </span>
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded bg-purple-50 text-[#753C8D] border border-purple-200 shrink-0">
                            {adm.orgCode}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-2 truncate mt-0.5">
                          {adm.adminEmail && <span>{adm.adminEmail}</span>}
                          {adm.totalUsers !== undefined && (
                            <span>• {adm.totalUsers} {adm.totalUsers === 1 ? 'user' : 'users'}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {isSelected && (
                      <Check className="w-4 h-4 text-[#753C8D] shrink-0" />
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Footer Count */}
          <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 text-[10px] text-slate-400 flex items-center justify-between">
            <span>Showing {filteredAdmins.length} of {admins.length} organizations</span>
            <span className="font-mono text-slate-500">Esc to close</span>
          </div>
        </div>
      )}
    </div>
  );
}

