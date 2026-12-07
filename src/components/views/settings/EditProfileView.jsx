import {
  Check,
  ChevronDown,
  Info,
  Trash2,
  Upload,
  UserCog
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useIndianStates } from '../../../data/indianStates';
import { formatGstinInput, formatPhoneInput, formatPincodeInput, getPhoneMaxLength, GSTIN_MAX_LENGTH } from '../../../utils/validationUtils';
import { validateGstin } from '../../../utils/gstValidation';
import { deriveCompanyStateCode } from '../../../utils/businessProfile';
import { getGstStateName } from '../../../utils/gstStates';

import { authStore } from '../../../services/api';
import businessProfileService from '../../../utils/businessProfile';
import salesStorage from '../../../utils/salesStorage';
import PageSectionHeader from '../../common/PageSectionHeader';
import './ui/settings-ui.css';

export default function EditProfileView({
  onNavigateBack,
  onSaveSuccess,
}) {
  const { states } = useIndianStates();

  // Determine active authenticated user to isolate profile per user
  const [currentUser, setCurrentUser] = useState(() => {
    return authStore.getUser() || salesStorage.getCurrentUser() || null;
  });

  const userKey = useMemo(() => {
    return currentUser?.email ? currentUser.email.toLowerCase().trim() : (currentUser?.id ? String(currentUser.id) : 'default');
  }, [currentUser]);

  const userDraftKey = `taxzilla_profile_draft_${userKey}`;

  // Helper to load current user's profile data
  const loadProfileForUser = (targetKey) => {
    try {
      if (typeof sessionStorage !== 'undefined') {
        const draft = sessionStorage.getItem(`taxzilla_profile_draft_${targetKey}`);
        if (draft) return JSON.parse(draft);
      }
    } catch {}
    return businessProfileService.getProfile(targetKey);
  };

  const initialProfile = useMemo(() => loadProfileForUser(userKey), [userKey]);

  // User & Business Details Form States (isolated per user)
  const [userName, setUserName] = useState(() => initialProfile?.userName ?? (currentUser?.name || 'Super Admin'));
  const [businessName, setBusinessName] = useState(() => initialProfile?.businessName ?? (currentUser?.businessName || (currentUser?.name ? `${currentUser.name} Accounts` : 'Demo')));
  const [phoneNumber, setPhoneNumber] = useState(() => initialProfile?.phoneNumber ?? initialProfile?.phone ?? (currentUser?.phone || ''));
  const [gstin, setGstin] = useState(() => initialProfile?.gstin ?? '');
  const [emailId, setEmailId] = useState(() => initialProfile?.emailId ?? initialProfile?.email ?? (currentUser?.email || ''));
  const [beginningDate, setBeginningDate] = useState(() => initialProfile?.beginningDate ?? '2026-04-01');

  // More Details Form States
  const [businessType, setBusinessType] = useState(() => initialProfile?.businessType ?? '');
  const [businessCategory, setBusinessCategory] = useState(() => initialProfile?.businessCategory ?? 'Accounting & CA');
  const [stateName, setStateName] = useState(() => initialProfile?.stateName ?? initialProfile?.state ?? '');
  const [pincode, setPincode] = useState(() => initialProfile?.pincode ?? '');

  // Right Column: separate profile image and signature image per user
  const [businessAddress, setBusinessAddress] = useState(() => initialProfile?.businessAddress ?? initialProfile?.address ?? '');
  const [logoImage, setLogoImage] = useState(() => {
    try {
      if (userKey) {
        const storedUserImg = localStorage.getItem(`taxzilla_user_asset_${userKey}_profileImage`);
        if (storedUserImg) return storedUserImg;
      }
    } catch {}
    return initialProfile?.logoImage ?? null;
  });

  const [signatureImage, setSignatureImage] = useState(() => {
    try {
      if (userKey) {
        const storedUserSig = localStorage.getItem(`taxzilla_user_asset_${userKey}_signatureImage`);
        if (storedUserSig) return storedUserSig;
      }
    } catch {}
    return initialProfile?.signatureImage ?? null;
  });

  // Re-sync form fields if user switches session while view is open
  useEffect(() => {
    const handleAuthSwitch = (e) => {
      const switchedUser = e?.detail || authStore.getUser() || salesStorage.getCurrentUser();
      if (switchedUser) {
        setCurrentUser(switchedUser);
        const nextKey = switchedUser.email ? switchedUser.email.toLowerCase().trim() : (switchedUser.id ? String(switchedUser.id) : 'default');
        const freshProfile = loadProfileForUser(nextKey);
        if (freshProfile) {
          setUserName(freshProfile.userName || switchedUser.name || '');
          setBusinessName(freshProfile.businessName || freshProfile.name || '');
          setPhoneNumber(freshProfile.phoneNumber || freshProfile.phone || '');
          setGstin(freshProfile.gstin || '');
          setEmailId(freshProfile.emailId || freshProfile.email || '');
          setBeginningDate(freshProfile.beginningDate || '2026-04-01');
          setBusinessType(freshProfile.businessType || '');
          setBusinessCategory(freshProfile.businessCategory || 'Accounting & CA');
          setStateName(freshProfile.stateName || freshProfile.state || '');
          setPincode(freshProfile.pincode || '');
          setBusinessAddress(freshProfile.businessAddress || freshProfile.address || '');
          setLogoImage(freshProfile.logoImage || null);
          setSignatureImage(freshProfile.signatureImage || null);
        }
      }
    };

    window.addEventListener('taxzilla_user_session_switched', handleAuthSwitch);
    window.addEventListener('taxzilla_auth_changed', handleAuthSwitch);
    return () => {
      window.removeEventListener('taxzilla_user_session_switched', handleAuthSwitch);
      window.removeEventListener('taxzilla_auth_changed', handleAuthSwitch);
    };
  }, []);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState('');

  // File Inputs
  const logoInputRef = useRef(null);
  const signatureInputRef = useRef(null);

  // Auto-save changes temporarily to user-scoped sessionStorage
  useEffect(() => {
    const profileData = {
      userName,
      businessName,
      phoneNumber,
      gstin,
      emailId,
      beginningDate,
      businessType,
      businessCategory,
      stateName,
      stateCode: deriveCompanyStateCode({ gstin, stateName }),
      pincode,
      businessAddress,
      logoImage,
      signatureImage,
      updatedAt: new Date().toISOString(),
    };
    try {
      const serialized = JSON.stringify(profileData);
      sessionStorage.setItem(userDraftKey, serialized);
      if (userKey === 'default') {
        sessionStorage.setItem('user_business_profile', serialized);
        sessionStorage.setItem('taxzilla_profile_data', serialized);
      }
      // Update in-memory service for current user
      businessProfileService.setProfile(profileData, userKey);
    } catch (err) {
      console.warn('Temporary sessionStorage save warning:', err);
    }
  }, [
    userDraftKey,
    userKey,
    userName,
    businessName,
    phoneNumber,
    gstin,
    emailId,
    beginningDate,
    businessType,
    businessCategory,
    stateName,
    pincode,
    businessAddress,
    logoImage,
    signatureImage,
  ]);

  // Calculate profile completion percentage for circular progress bar
  const completionPercentage = useMemo(() => {
    const fields = [
      Boolean(logoImage),
      Boolean(userName.trim()),
      Boolean(businessName.trim()),
      Boolean(phoneNumber.trim()),
      Boolean(gstin.trim()),
      Boolean(emailId.trim()),
      Boolean(beginningDate.trim()),
      Boolean(businessType.trim()),
      Boolean(businessCategory.trim()),
      Boolean(stateName.trim()),
      Boolean(pincode.trim()),
      Boolean(businessAddress.trim()),
      Boolean(signatureImage),
    ];
    const filledCount = fields.filter(Boolean).length;
    return Math.round((filledCount / fields.length) * 100);
  }, [
    logoImage,
    userName,
    businessName,
    phoneNumber,
    gstin,
    emailId,
    beginningDate,
    businessType,
    businessCategory,
    stateName,
    pincode,
    businessAddress,
    signatureImage,
  ]);

  // Handle Logo Upload
  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        setLogoImage(uploadEvent.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Handle Signature Upload
  const handleSignatureUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        setSignatureImage(uploadEvent.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = () => {
    const gstinCheck = validateGstin(gstin);
    if (!gstinCheck.valid) {
      alert(`Invalid GSTIN "${gstin}". ${gstinCheck.error}`);
      return;
    }

    // Persist separate user profile image and signature image
    if (userKey) {
      try {
        if (logoImage) {
          localStorage.setItem(`taxzilla_user_asset_${userKey}_profileImage`, logoImage);
        } else {
          localStorage.removeItem(`taxzilla_user_asset_${userKey}_profileImage`);
        }
        if (signatureImage) {
          localStorage.setItem(`taxzilla_user_asset_${userKey}_signatureImage`, signatureImage);
        } else {
          localStorage.removeItem(`taxzilla_user_asset_${userKey}_signatureImage`);
        }
      } catch (err) {
        console.warn('Failed to save user assets to localStorage:', err);
      }

      const finalUserName = userName.trim() || currentUser?.name || 'Super Admin';

      // Update active user in authStore and session
      let updatedActive = null;
      try {
        const active = authStore.getUser() || currentUser;
        if (active) {
          updatedActive = {
            ...active,
            name: finalUserName,
            profileImage: logoImage,
            signatureImage: signatureImage,
            businessName: businessName,
            phone: phoneNumber,
          };
          authStore.setUser(updatedActive);
          sessionStorage.setItem('taxzilla_auth_user', JSON.stringify(updatedActive));
          localStorage.setItem('taxzilla_current_user', JSON.stringify(updatedActive));
          setCurrentUser(updatedActive);
        }
      } catch {}

      window.dispatchEvent(
        new CustomEvent('taxzilla-user-profile-updated', {
          detail: { email: userKey, name: finalUserName, profileImage: logoImage, signatureImage: signatureImage, businessName },
        })
      );
      if (updatedActive) {
        window.dispatchEvent(new CustomEvent('taxzilla_user_session_switched', { detail: updatedActive }));
        window.dispatchEvent(new CustomEvent('taxzilla_auth_changed', { detail: updatedActive }));
        window.dispatchEvent(new CustomEvent('taxzilla_authority_updated', { detail: updatedActive }));
      }
    }

    // Persist separate business profile state for this user
    const profileData = {
      userName: userName.trim() || currentUser?.name || 'Super Admin',
      businessName,
      phoneNumber,
      gstin,
      emailId,
      beginningDate,
      businessType,
      businessCategory,
      stateName,
      stateCode: deriveCompanyStateCode({ gstin, stateName }),
      pincode,
      businessAddress,
      logoImage,
      signatureImage,
      savedAt: new Date().toISOString(),
    };

    try {
      businessProfileService.saveProfile(profileData, userKey);
      sessionStorage.removeItem(userDraftKey);
      setToastMessage('Profile data saved and synchronized successfully!');
      setTimeout(() => setToastMessage(''), 3000);
    } catch (e) {
      console.error(e);
    }

    if (onSaveSuccess) {
      onSaveSuccess(profileData);
    } else if (onNavigateBack) {
      setTimeout(() => {
        onNavigateBack();
      }, 400);
    }
  };

  const handleCancel = () => {
    try {
      sessionStorage.removeItem(userDraftKey);
    } catch {}
    if (onNavigateBack) {
      onNavigateBack();
    }
  };

  // SVG Circular progress bar measurements
  const circleSize = 136; // px
  const strokeWidth = 5;
  const radius = (circleSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (completionPercentage / 100) * circumference;

  return (
    <div className="tz-settings tz-form flex-1 bg-slate-50 font-sans flex flex-col min-h-full">
      {/* 1. Header with Title */}
      <div className="px-4 sm:px-6 pt-4 shrink-0 max-w-[1200px] w-full mx-auto">
      <PageSectionHeader
        icon={UserCog}
        title="Edit Profile"
        breadcrumbs={[{ label: 'Settings', to: '/settings' }, { label: 'Edit Profile' }]}
        badge={<>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/60 shadow-2xs">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            SessionStorage Active
          </span>
          {(userName || currentUser?.name) && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-purple-50 text-purple-700 border border-purple-200/60 shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
              User: {userName || currentUser.name} ({currentUser?.role || currentUser?.roleName || 'User'})
            </span>
          )}
        </>}
        description="Update your name, contact details and password."
      />
      </div>

      {/* 2. Scrollable Body Content */}
      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6 max-w-[1200px] w-full mx-auto space-y-4">
        {/* Profile Picture with Circular Progress Bar Border */}
        <div className="tz-card flex flex-wrap items-center gap-5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5">
          <div className="relative inline-block">
            {/* SVG Progress Circle Ring */}
            <svg
              className="w-[136px] h-[136px] -rotate-90 transform"
              viewBox={`0 0 ${circleSize} ${circleSize}`}
            >
              {/* Background circle track */}
              <circle
                cx={circleSize / 2}
                cy={circleSize / 2}
                r={radius}
                fill="transparent"
                stroke="#f6eef9"
                strokeWidth={strokeWidth}
              />
              {/* Animated/Rendered Progress arc (Blue border progress) */}
              <circle
                cx={circleSize / 2}
                cy={circleSize / 2}
                r={radius}
                fill="transparent"
                stroke="#753c8d"
                strokeWidth={strokeWidth}
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                className="transition-all duration-500 ease-out"
              />
            </svg>

            {/* Inner Avatar / Add Logo Circle */}
            <div
              onClick={() => logoInputRef.current?.click()}
              className="absolute inset-[8px] rounded-full bg-[#f0f4f9] hover:bg-[#e6edf6] transition flex flex-col items-center justify-center cursor-pointer overflow-hidden border border-slate-100 group shadow-inner"
              title="Click to add logo"
            >
              {logoImage ? (
                <img
                  src={logoImage}
                  alt="Business Logo"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-center px-2 select-none">
                  <span className="text-sm font-semibold text-slate-400 group-hover:text-slate-600 transition">
                    Add
                  </span>
                  <span className="text-sm font-semibold text-slate-400 group-hover:text-slate-600 transition">
                    Logo
                  </span>
                </div>
              )}
            </div>

            {/* Edit / Camera Floating Icon at Bottom Right */}
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="absolute bottom-1 right-1 w-7 h-7 rounded-full bg-white border border-slate-200 shadow-md flex items-center justify-center text-slate-500 hover:text-theme-purple hover:scale-105 transition cursor-pointer"
              title="Upload logo"
            >
              <svg
                className="w-3.5 h-3.5 fill-none stroke-current stroke-[2.2]"
                viewBox="0 0 24 24"
              >
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
              </svg>
            </button>

            {/* Hidden Input for Logo */}
            <input
              type="file"
              ref={logoInputRef}
              onChange={handleLogoUpload}
              accept="image/*"
              className="hidden"
            />
          </div>

          <p className="text-xs font-semibold text-slate-600">
            Profile Completion: <span className="text-theme-purple font-bold">{completionPercentage}%</span>
          </p>
        </div>

        {/* 3. Form Sections in Grid Layout */}
        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {/* Column 1: Business Details */}
          <section className="tz-card min-w-0 space-y-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5">
            <h2 className="text-[14px] font-semibold text-slate-900">Business Details</h2>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Username<span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="e.g. Super Admin"
                className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-theme-purple transition"
              />
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                Displayed in your profile and sidebar
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Business Name<span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Taxzilla Accounts Solutions"
                className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-theme-purple transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(formatPhoneInput(e.target.value))}
                maxLength={getPhoneMaxLength(phoneNumber)}
                placeholder="+91 98765 43210"
                className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-theme-purple transition"
              />
            </div>

            <div>
              <div className="flex items-center gap-1 mb-1">
                <label className="text-[11px] font-semibold text-slate-500">
                  GSTIN
                </label>
                <div className="relative group cursor-pointer">
                  <Info className="w-3 h-3 text-slate-400 group-hover:text-slate-600 transition" />
                  <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 hidden group-hover:block w-48 p-2 bg-slate-800 text-[10px] text-white rounded shadow-lg z-20">
                    Goods and Services Tax Identification Number (15-character format)
                  </div>
                </div>
              </div>
              <input
                type="text"
                value={gstin}
                onChange={(e) => {
                  const next = formatGstinInput(e.target.value);
                  setGstin(next);
                  // A valid GSTIN fixes the company state (its first two digits).
                  const check = validateGstin(next);
                  if (next && check.valid && check.stateCode) setStateName(getGstStateName(check.stateCode));
                }}
                maxLength={GSTIN_MAX_LENGTH}
                placeholder="29AABCU9603R1ZM"
                className={`w-full px-3 py-2 text-xs text-slate-800 bg-white border rounded-md focus:outline-none focus:ring-1 transition uppercase font-mono ${
                  !validateGstin(gstin).valid
                    ? 'border-amber-400 focus:border-rose-500 bg-amber-50/20'
                    : 'border-slate-200 focus:border-sky-500 focus:ring-theme-purple'
                }`}
              />
              {!validateGstin(gstin).valid && (
                <span data-testid="gstin-error" className="text-[10px] text-amber-600 mt-1 block">
                  {validateGstin(gstin).error}
                </span>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Email ID
              </label>
              <input
                type="email"
                value={emailId}
                onChange={(e) => setEmailId(e.target.value)}
                placeholder="billing@taxzilla.com"
                className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-theme-purple transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Account Books Beginning Date
              </label>
              <div className="relative">
                <input
                  type="date"
                  value={beginningDate}
                  onChange={(e) => setBeginningDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-theme-purple transition pr-9"
                />
              </div>
            </div>
          </section>

          {/* Column 2: More Details */}
          <section className="tz-card min-w-0 space-y-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5">
            <h2 className="text-[14px] font-semibold text-slate-900">More Details</h2>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Business Type
              </label>
              <div className="relative">
                <select
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-theme-purple transition appearance-none pr-8 cursor-pointer"
                >
                  <option value="">Select Business Type</option>
                  <option value="Retail">Retail</option>
                  <option value="Wholesale">Wholesale</option>
                  <option value="Distributor">Distributor</option>
                  <option value="Manufacturer">Manufacturer</option>
                  <option value="Services">Services</option>
                  <option value="Other">Other</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Business Category
              </label>
              <div className="relative">
                <select
                  value={businessCategory}
                  onChange={(e) => setBusinessCategory(e.target.value)}
                  className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-theme-purple transition appearance-none pr-8 cursor-pointer"
                >
                  <option value="Accounting & CA">Accounting & CA</option>
                  <option value="Electronics">Electronics</option>
                  <option value="FMCG & Grocery">FMCG & Grocery</option>
                  <option value="Garments & Apparel">Garments & Apparel</option>
                  <option value="Hardware & Tools">Hardware & Tools</option>
                  <option value="Pharmacy & Medical">Pharmacy & Medical</option>
                  <option value="Other">Other</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                State
              </label>
              <div className="relative">
                <select
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-theme-purple transition appearance-none pr-8 cursor-pointer"
                >
                  <option value="">Select State</option>
                  {states.map((st) => (
                    <option key={st.code} value={st.name}>
                      {st.code} - {st.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Pincode
              </label>
              <input
                type="text"
                value={pincode}
                onChange={(e) => setPincode(formatPincodeInput(e.target.value))}
                maxLength={6}
                placeholder="560068"
                className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-theme-purple transition"
              />
            </div>
          </section>

          {/* Column 3: Business Address & Signature */}
          <section className="tz-card min-w-0 space-y-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5">
            <h2 className="text-[14px] font-semibold text-slate-900">Business Address &amp; Signature</h2>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Business Address
              </label>
              <textarea
                value={businessAddress}
                onChange={(e) => setBusinessAddress(e.target.value)}
                placeholder="Enter complete postal business address"
                rows={4}
                className="w-full px-3 py-2 text-xs text-slate-800 bg-white border border-slate-200 rounded-md focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-theme-purple transition resize-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-slate-500">
                  Add Signature
                </label>
                {signatureImage && (
                  <button
                    type="button"
                    onClick={() => setSignatureImage(null)}
                    className="text-red-500 hover:text-red-700 text-xs flex items-center gap-1 transition cursor-pointer"
                    title="Remove signature"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>

              {/* Signature Box */}
              <div
                onClick={() => signatureInputRef.current?.click()}
                className="w-full h-32 border border-slate-200 rounded-md bg-[#fafafa] hover:bg-slate-50 transition flex flex-col items-center justify-center p-3 cursor-pointer relative overflow-hidden group shadow-inner"
              >
                {signatureImage ? (
                  <img
                    src={signatureImage}
                    alt="Digital Signature"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-slate-400 group-hover:text-slate-600 transition">
                    <Upload className="w-6 h-6 mb-1.5 stroke-[1.5]" />
                    <span className="text-xs font-semibold">Upload Digital Signature</span>
                    <span className="text-[10px] text-slate-400">PNG, JPG, or SVG</span>
                  </div>
                )}
              </div>

              {/* Hidden Input for Signature */}
              <input
                type="file"
                ref={signatureInputRef}
                onChange={handleSignatureUpload}
                accept="image/*"
                className="hidden"
              />
            </div>
          </section>
        </div>
      </div>

      {/* 4. Bottom Footer Action Buttons */}
      <div className="sticky bottom-0 z-10 px-4 sm:px-8 py-3 border-t border-slate-200 bg-white/95 backdrop-blur flex items-center justify-end gap-3 shrink-0">
        <button
          type="button"
          onClick={handleCancel}
          className="px-5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition cursor-pointer"
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={handleSave}
          className="px-6 py-2 text-xs font-semibold text-white bg-theme-purple hover:bg-theme-purple-dark rounded-md shadow-xs transition cursor-pointer"
        >
          Save Changes
        </button>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-xl text-xs flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <Check className="w-4 h-4 text-emerald-400 stroke-[2.5]" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
