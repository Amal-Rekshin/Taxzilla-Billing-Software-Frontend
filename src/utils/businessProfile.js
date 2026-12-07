/**
 * businessProfile.js
 * Centralized service for user and business profiles in Taxzilla.
 * Supports distinct, isolated profile data for each user.
 * Connected to Spring Boot backend (/businesses/{id}).
 * Persists user profiles across sessions with synchronized in-memory state.
 */

import api, { authStore } from '../services/api.js';
import { env } from '../config/env.js';
import { formatGstinInput } from './validationUtils.js';
import { resolveCompanyState, getGstStateName } from './gstStates.js';

export const DEFAULT_PROFILE = {
  // userName: 'Super Admin',
  // businessName: 'Taxzilla Accounts Solutions',
  // name: 'Taxzilla Accounts Solutions',
  // phoneNumber: '+91 98765 43210',
  // phone: '+91 98765 43210',
  // gstin: '',
  // emailId: 'billing@taxzilla.com',
  // email: 'billing@taxzilla.com',
  // // No default state: it is derived from the saved GSTIN or state (see deriveCompanyStateCode).
  // stateName: '',
  // state: '',
  // stateCode: '',
  // pincode: '',
  // businessAddress: '',
  // address: '',
  // businessType: 'Retail / Wholesale',
  // businessCategory: 'Accounting & CA',
  // beginningDate: '2026-04-01',
  // logoImage: null,
  // signatureImage: null,
  // termsAndConditions: '',
  // notes: '',
};

export const PROFILE_STORAGE_PREFIX = 'taxzilla_user_profile_';

/**
 * Resolves a normalized user identifier key.
 * Prioritizes email, then ID, then fallback to 'default'.
 */
export const resolveUserKey = (userOrKey) => {
  if (typeof userOrKey === 'string' && userOrKey.trim()) {
    return userOrKey.toLowerCase().trim();
  }
  if (userOrKey && typeof userOrKey === 'object') {
    if (userOrKey.email) return userOrKey.email.toLowerCase().trim();
    if (userOrKey.id) return String(userOrKey.id).trim();
  }

  // Fallback to active authentication store or sessionStorage
  const activeUser = authStore.getUser();
  if (activeUser?.email) return activeUser.email.toLowerCase().trim();
  if (activeUser?.id) return String(activeUser.id).trim();

  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem('taxzilla_auth_user');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.email) return parsed.email.toLowerCase().trim();
        if (parsed?.id) return String(parsed.id).trim();
      }
    }
  } catch { }

  return 'default';
};

/**
 * Generates an initial baseline profile for a given user.
 */
export const getInitialProfileForUser = (userOrKey) => {
  let activeUser = null;
  if (userOrKey && typeof userOrKey === 'object') {
    activeUser = userOrKey;
  } else {
    activeUser = authStore.getUser();
    if (!activeUser && typeof sessionStorage !== 'undefined') {
      try {
        const raw = sessionStorage.getItem('taxzilla_auth_user');
        if (raw) activeUser = JSON.parse(raw);
      } catch { }
    }
  }

  const key = resolveUserKey(userOrKey || activeUser);
  const isAdmin =
    (env.adminEmail && key === env.adminEmail.toLowerCase()) ||
    key === 'default' ||
    activeUser?.role === 'Admin' ||
    activeUser?.roleId === 'ROLE_ADMIN' ||
    activeUser?.isAdminPortal;

  const defaultName = activeUser?.businessName || (activeUser?.name ? `${activeUser.name} Accounts` : DEFAULT_PROFILE.businessName);
  const defaultUserName = activeUser?.name || 'Super Admin';

  return {
    ...DEFAULT_PROFILE,
    userName: defaultUserName,
    businessName: isAdmin ? DEFAULT_PROFILE.businessName : defaultName,
    name: isAdmin ? DEFAULT_PROFILE.name : defaultName,
    phoneNumber: activeUser?.phone || activeUser?.phoneNumber || DEFAULT_PROFILE.phoneNumber,
    phone: activeUser?.phone || activeUser?.phoneNumber || DEFAULT_PROFILE.phone,
    emailId: activeUser?.email || DEFAULT_PROFILE.emailId,
    email: activeUser?.email || DEFAULT_PROFILE.email,
  };
};

/**
 * The company's 2-digit GST state code, from its GSTIN first, then the saved state code, then the
 * saved state name. '' when none of them resolves (never a default state).
 */
export const deriveCompanyStateCode = (profile) => resolveCompanyState({
  gstin: profile?.gstin,
  stateCode: profile?.stateCode,
  state: profile?.stateName || profile?.state,
}).code;

/**
 * Normalizes profile fields ensuring all alias variations are synchronized.
 */
const normalizeProfileData = (profile) => {
  if (!profile) return { ...DEFAULT_PROFILE };
  const uName = profile.userName || profile.name || DEFAULT_PROFILE.userName;
  const bName = profile.businessName || profile.name || DEFAULT_PROFILE.businessName;
  const pPhone = profile.phoneNumber || profile.phone || DEFAULT_PROFILE.phoneNumber;
  const pEmail = profile.emailId || profile.email || DEFAULT_PROFILE.emailId;
  const derivedStateCode = deriveCompanyStateCode(profile);
  const pState = (derivedStateCode && getGstStateName(derivedStateCode)) || profile.stateName || profile.state || DEFAULT_PROFILE.stateName;
  const pAddr = profile.businessAddress || profile.address || DEFAULT_PROFILE.businessAddress;

  return {
    ...profile,
    userName: uName,
    businessName: bName,
    name: bName,
    phoneNumber: pPhone,
    phone: pPhone,
    emailId: pEmail,
    email: pEmail,
    stateName: pState,
    state: pState,
    stateCode: derivedStateCode,
    businessAddress: pAddr,
    address: pAddr,
  };
};

// In-memory cache map for all loaded user profiles
const userProfilesMap = new Map();

// Active business profile state for backwards compatibility
let activeBusinessProfile = { ...DEFAULT_PROFILE };

export const businessProfileService = {
  /**
   * Retrieves profile for the specified user or currently active user.
   */
  getProfile(userOrKey) {
    const key = resolveUserKey(userOrKey);

    // 1. Check in-memory map
    let profile = userProfilesMap.get(key);

    // 2. If not in memory, check sessionStorage and localStorage
    if (!profile) {
      try {
        if (typeof sessionStorage !== 'undefined') {
          const sessionData = sessionStorage.getItem(`${PROFILE_STORAGE_PREFIX}${key}`);
          if (sessionData) profile = JSON.parse(sessionData);
        }
        if (!profile && typeof localStorage !== 'undefined') {
          const localData = localStorage.getItem(`${PROFILE_STORAGE_PREFIX}${key}`);
          if (localData) profile = JSON.parse(localData);
        }
      } catch (err) {
        console.warn(`[businessProfile] Failed parsing stored profile for ${key}:`, err);
      }
    }

    // 3. Backward compatibility for 'default' user with legacy storage keys
    if (!profile && key === 'default') {
      try {
        if (typeof sessionStorage !== 'undefined') {
          const legacy = sessionStorage.getItem('user_business_profile') || sessionStorage.getItem('taxzilla_profile_data');
          if (legacy) profile = JSON.parse(legacy);
        }
      } catch { }
    }

    // 4. Fallback to initial profile
    if (!profile) {
      profile = getInitialProfileForUser(userOrKey || key);
    }

    // 5. Ensure separate user assets (profile image & signature) are attached if available
    try {
      if (typeof localStorage !== 'undefined' && key) {
        const storedUserImg = localStorage.getItem(`taxzilla_user_asset_${key}_profileImage`);
        if (storedUserImg) profile.logoImage = storedUserImg;
        const storedUserSig = localStorage.getItem(`taxzilla_user_asset_${key}_signatureImage`);
        if (storedUserSig) profile.signatureImage = storedUserSig;
      }
    } catch { }

    const normalized = normalizeProfileData(profile);
    userProfilesMap.set(key, normalized);

    // If fetching for the active session, keep activeBusinessProfile aligned
    const currentActiveKey = resolveUserKey();
    if (key === currentActiveKey) {
      activeBusinessProfile = { ...normalized };
    }

    return normalized;
  },

  /**
   * Updates profile data for a specific user in-memory.
   */
  setProfile(profile, userOrKey) {
    if (!profile) return;
    const key = resolveUserKey(userOrKey);
    const existing = this.getProfile(key);
    const merged = normalizeProfileData({ ...existing, ...profile });

    userProfilesMap.set(key, merged);

    const currentActiveKey = resolveUserKey();
    if (key === currentActiveKey) {
      activeBusinessProfile = { ...merged };
      this.emitUpdate();
    }
  },

  /**
   * Persists profile changes for a specific user to storage, in-memory state, and backend.
   */
  async saveProfile(updatedData, userOrKey) {
    const key = resolveUserKey(userOrKey);
    const existing = this.getProfile(key);

    const sanitized = normalizeProfileData({
      ...existing,
      ...updatedData,
      gstin: updatedData?.gstin !== undefined ? formatGstinInput(updatedData.gstin) : existing.gstin,
    });

    userProfilesMap.set(key, sanitized);

    // Persist to localStorage and sessionStorage under user-scoped keys
    try {
      const serialized = JSON.stringify(sanitized);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(`${PROFILE_STORAGE_PREFIX}${key}`, serialized);
      }
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(`${PROFILE_STORAGE_PREFIX}${key}`, serialized);
        // Also keep legacy keys updated for default profile
        if (key === 'default') {
          sessionStorage.setItem('user_business_profile', serialized);
          sessionStorage.setItem('taxzilla_profile_data', serialized);
        }
      }
    } catch (storageErr) {
      console.warn(`[businessProfile] Storage write warning for ${key}:`, storageErr);
    }

    // Persist user-specific assets
    try {
      if (typeof localStorage !== 'undefined' && key) {
        if (sanitized.logoImage) {
          localStorage.setItem(`taxzilla_user_asset_${key}_profileImage`, sanitized.logoImage);
        } else {
          localStorage.removeItem(`taxzilla_user_asset_${key}_profileImage`);
        }
        if (sanitized.signatureImage) {
          localStorage.setItem(`taxzilla_user_asset_${key}_signatureImage`, sanitized.signatureImage);
        } else {
          localStorage.removeItem(`taxzilla_user_asset_${key}_signatureImage`);
        }
      }
    } catch { }

    const currentActiveKey = resolveUserKey();
    if (key === currentActiveKey) {
      activeBusinessProfile = { ...sanitized };
      this.emitUpdate();
    }

    // Sync to backend business if business ID is present and user is admin or owner
    const bizId = sanitized.id || authStore.getBusinessId();
    if (bizId && typeof bizId === 'string' && bizId.includes('-')) {
      try {
        await api.businesses.update(bizId, {
          name: sanitized.businessName || sanitized.name,
          phone: sanitized.phoneNumber || sanitized.phone,
          gstin: sanitized.gstin,
          email: sanitized.emailId || sanitized.email,
          stateName: sanitized.stateName,
          stateCode: deriveCompanyStateCode(sanitized) || undefined,
          address: sanitized.businessAddress || sanitized.address,
          logoUrl: sanitized.logoImage || null,
          signatureUrl: sanitized.signatureImage || null,
        });
      } catch (err) {
        console.warn('[businessProfile] Backend update failed:', err);
      }
    }

    return sanitized;
  },

  /**
   * Fast hydration from single-request /api/bootstrap payload.
   */
  hydrateFromBootstrap(biz, userOrKey) {
    if (!biz) return;
    const key = resolveUserKey(userOrKey);
    const synced = normalizeProfileData({
      id: biz.id,
      businessName: biz.name || DEFAULT_PROFILE.businessName,
      name: biz.name || DEFAULT_PROFILE.name,
      phoneNumber: biz.phone || DEFAULT_PROFILE.phoneNumber,
      phone: biz.phone || DEFAULT_PROFILE.phone,
      gstin: biz.gstin || '',
      emailId: biz.email || DEFAULT_PROFILE.emailId,
      email: biz.email || DEFAULT_PROFILE.email,
      stateName: biz.stateName || '',
      stateCode: biz.stateCode || '',
      businessAddress: biz.address || DEFAULT_PROFILE.businessAddress,
      address: biz.address || DEFAULT_PROFILE.address,
      termsAndConditions: biz.termsAndConditions || '',
      notes: biz.notes || '',
      logoImage: biz.logoUrl || null,
      signatureImage: biz.signatureUrl || null,
    });
    this.setProfile(synced, key);
  },

  /**
   * Synchronizes business profile with backend, respecting user-specific overrides.
   */
  async syncFromBackend(businessId, userOrKey) {
    const key = resolveUserKey(userOrKey);
    const bizId = businessId || authStore.getBusinessId();
    if (!bizId) return this.getProfile(key);

    try {
      const biz = await api.businesses.get(bizId);
      if (biz) {
        // Check if user already customized their own profile
        const hasCustomProfile = typeof localStorage !== 'undefined' && localStorage.getItem(`${PROFILE_STORAGE_PREFIX}${key}`);
        if (!hasCustomProfile) {
          const synced = normalizeProfileData({
            id: biz.id,
            businessName: biz.name || DEFAULT_PROFILE.businessName,
            name: biz.name || DEFAULT_PROFILE.name,
            phoneNumber: biz.phone || DEFAULT_PROFILE.phoneNumber,
            phone: biz.phone || DEFAULT_PROFILE.phone,
            gstin: biz.gstin || '',
            emailId: biz.email || DEFAULT_PROFILE.emailId,
            email: biz.email || DEFAULT_PROFILE.email,
            stateName: biz.stateName || '',
            stateCode: biz.stateCode || '',
            businessAddress: biz.address || DEFAULT_PROFILE.businessAddress,
            address: biz.address || DEFAULT_PROFILE.address,
            termsAndConditions: biz.termsAndConditions || '',
            notes: biz.notes || '',
            logoImage: biz.logoUrl || null,
            signatureImage: biz.signatureUrl || null,
          });
          this.setProfile(synced, key);
        }
      }
    } catch (err) {
      if (err?.status === 403 || err?.message?.includes('Firm does not belong')) {
        authStore.setBusinessId(null);
        if (typeof api?.setActiveFirmId === 'function') {
          api.setActiveFirmId(null);
        }
      } else {
        console.warn('[businessProfile] Failed to fetch business profile from backend:', err?.message || err);
      }
    }
    return this.getProfile(key);
  },

  /**
   * Broadcast profile updates to window components.
   */
  emitUpdate(customDetail) {
    if (typeof window !== 'undefined') {
      const detail = customDetail || activeBusinessProfile;
      window.dispatchEvent(
        new CustomEvent('taxzilla-profile-updated', { detail })
      );
      window.dispatchEvent(new Event('storage'));
    }
  },

  /**
   * Resets or clears a user's cached profile.
   */
  clearUserProfile(userOrKey) {
    const key = resolveUserKey(userOrKey);
    userProfilesMap.delete(key);
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(`${PROFILE_STORAGE_PREFIX}${key}`);
      if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(`${PROFILE_STORAGE_PREFIX}${key}`);
    } catch { }
  },
};

// Listen to session switches to instantly align active profile with newly active user
if (typeof window !== 'undefined') {
  const handleUserChange = (e) => {
    const switchedUser = e?.detail || authStore.getUser();
    const key = resolveUserKey(switchedUser);
    const profile = businessProfileService.getProfile(key);
    businessProfileService.emitUpdate(profile);
  };

  window.addEventListener('taxzilla_user_session_switched', handleUserChange);
  window.addEventListener('taxzilla_auth_changed', handleUserChange);
}

export default businessProfileService;
