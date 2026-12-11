import React, { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, X, ArrowRight, Sparkles, Building2, Image, Package, Users, FileText, Palette } from 'lucide-react';
import { useDashboardQuery } from '../hooks/useDashboardQuery';
import { dashboardApi } from '../api/dashboardApi';
import itemsStorage from '../../../utils/itemsStorage';
import partiesStorage from '../../../utils/partiesStorage';
import salesStorage from '../../../utils/salesStorage';
import { getCompanyInfo } from '../../../utils/documentDataService';
import { businessProfileService } from '../../../utils/businessProfile';
import settingsStorage from '../../../utils/settingsStorage';
import printResolver from '../../../utils/printConfigurationResolver';
import { useSubscriptionReadOnly } from '../../../components/common/ReadOnlyNotice';

const STEP_ICONS = {
  business_details: Building2,
  business_logo: Image,
  first_item: Package,
  first_party: Users,
  first_invoice: FileText,
  invoice_template: Palette,
};

/**
 * Checks whether an onboarding step requirement is already satisfied in live client state
 * without needing a network roundtrip or page reload.
 */
function isStepSatisfiedLocally(stepId) {
  try {
    switch (stepId) {
      case 'first_item': {
        const items = itemsStorage?.getItems?.() || [];
        return items.length > 0;
      }
      case 'first_party': {
        const parties = partiesStorage?.getParties?.() || [];
        return parties.length > 0;
      }
      case 'first_invoice': {
        const invoices = salesStorage?.getSaleInvoices?.() || salesStorage?.getAllSaleInvoices?.() || [];
        return invoices.length > 0;
      }
      case 'business_details': {
        const comp = getCompanyInfo?.() || {};
        const prof = businessProfileService?.getProfile?.() || {};
        const name = comp.name || prof.businessName || prof.companyName || settingsStorage?.getSetting?.('businessName');
        const addr = comp.address || prof.businessAddress || prof.address || settingsStorage?.getSetting?.('businessAddress');
        return Boolean(name && String(name).trim() && addr && String(addr).trim());
      }
      case 'business_logo': {
        const comp = getCompanyInfo?.() || {};
        const prof = businessProfileService?.getProfile?.() || {};
        const logo = comp.logo || comp.logoUrl || prof.logo || prof.logoUrl || settingsStorage?.getSetting?.('businessLogo') || settingsStorage?.getSetting?.('logoUrl');
        return Boolean(logo && String(logo).trim());
      }
      case 'invoice_template': {
        const printDoc = settingsStorage?.getNamespace?.('print') || {};
        const hasSavedPrint = Boolean(printDoc?.global || printDoc?.overrides);
        const firmKey = (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('taxzilla_active_business_id')) || 'default';
        const configuredFlag =
          typeof localStorage !== 'undefined' &&
          (localStorage.getItem(`taxzilla_template_configured_${firmKey}`) === 'true' ||
           Boolean(localStorage.getItem(`taxzilla_active_template_${firmKey}`)));
        const hasTemplateSetting = Boolean(
          settingsStorage?.getSetting?.('templateConfigured') ||
          hasSavedPrint ||
          printResolver?.hasDocumentOverride?.('sale')
        );
        return Boolean(configuredFlag || hasTemplateSetting);
      }
      default:
        return false;
    }
  } catch (err) {
    console.warn('[OnboardingChecklist] Local satisfaction check notice:', err);
    return false;
  }
}

export function OnboardingChecklist({ onNavigate, className = '' }) {
  let queryClient;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    queryClient = useQueryClient();
  } catch {
    // Graceful fallback in environments without QueryClientProvider
  }

  const { data, isLoading, isError } = useDashboardQuery({
    widget: 'onboarding',
    queryFn: () => dashboardApi.getOnboarding(),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const [dismissedLocally, setDismissedLocally] = useState(false);
  // Read-Only Mode: dismissing is a write (the server refuses it), so it shows the read-only notice instead.
  const { guardWriteAction } = useSubscriptionReadOnly();
  const [liveRevision, setLiveRevision] = useState(0);

  // Subscribe to all application domain events so the checklist updates INSTANTLY
  // without needing any page reload when requirements are satisfied!
  useEffect(() => {
    const handleDomainUpdate = () => {
      setLiveRevision((r) => r + 1);
      try {
        queryClient?.invalidateQueries?.({ queryKey: ['dashboard', 'onboarding'] });
      } catch {
        // ignore
      }
    };

    const domainEvents = [
      'taxzilla_items_data_updated',
      'taxzilla_parties_data_updated',
      'taxzilla_sales_data_updated',
      'taxzilla-profile-updated',
      'taxzilla_profile_updated',
      'taxzilla_company_updated',
      'taxzilla_settings_updated',
      'taxzilla_print_config_changed',
      'taxzilla_template_updated',
      'taxzilla_document_config_updated',
      'taxzilla_active_firm_changed',
      'storage',
    ];

    domainEvents.forEach((evt) => window.addEventListener(evt, handleDomainUpdate));
    window.addEventListener('focus', handleDomainUpdate);

    return () => {
      domainEvents.forEach((evt) => window.removeEventListener(evt, handleDomainUpdate));
      window.removeEventListener('focus', handleDomainUpdate);
    };
  }, [queryClient]);

  // Compute effective step completion by merging server response with live client state
  const baseSteps = data?.steps || [];
  const effectiveSteps = useMemo(() => {
    return baseSteps.map((step) => {
      const isLocallyDone = isStepSatisfiedLocally(step.id);
      return {
        ...step,
        completed: Boolean(step.completed || isLocallyDone),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseSteps, liveRevision]);

  const totalCount = effectiveSteps.length || data?.totalCount || 6;
  const completedCount = effectiveSteps.filter((s) => s.completed).length;
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const allCompleted = totalCount > 0 && completedCount === totalCount;

  // Once completely dismissed either by server flag or locally, hide the widget
  if (isLoading || isError || !data || data.dismissed || dismissedLocally) {
    return null;
  }

  const handleDismiss = () => guardWriteAction(async () => {
    setDismissedLocally(true);
    try {
      await dashboardApi.dismissOnboarding();
    } catch {
      // ignore
    }
  });

  const handleStepClick = (step) => {
    if (typeof onNavigate === 'function') {
      if (step.id === 'first_invoice') {
        onNavigate('/create-sale');
      } else if (step.id === 'invoice_template') {
        try {
          const firmKey = (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('taxzilla_active_business_id')) || 'default';
          localStorage.setItem(`taxzilla_template_configured_${firmKey}`, 'true');
        } catch {}
        sessionStorage.setItem('taxzilla_active_settings_tab', 'PRINT');
        onNavigate('/settings');
      } else if (step.id === 'business_details' || step.id === 'business_logo') {
        sessionStorage.setItem('taxzilla_active_settings_tab', 'GENERAL');
        onNavigate('/settings');
      } else if (step.link) {
        onNavigate(step.link);
      }
    }
  };

  return (
    <div
      data-testid="onboarding-checklist"
      className={`bg-gradient-to-br from-indigo-50/70 via-white to-indigo-50/40 rounded-xl border border-indigo-100 shadow-sm p-4 sm:p-5 relative overflow-hidden ${className}`}
    >
      {/* Decorative background accent */}
      <div className="absolute top-0 right-0 -mt-4 -mr-4 w-24 h-24 bg-indigo-500/5 rounded-full blur-xl pointer-events-none" />

      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-indigo-600 text-white shadow-sm">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-sm sm:text-base text-slate-900 tracking-tight">
              Get Started with Taxzilla
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {allCompleted
                ? 'All setup steps completed! Your business is billing-ready.'
                : 'Complete the initial setup steps to get your business billing-ready'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-full transition-colors ${
              allCompleted
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-indigo-100/80 text-indigo-700'
            }`}
          >
            {completedCount} of {totalCount} completed
          </span>
          <button
            type="button"
            onClick={handleDismiss}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            title="Dismiss checklist"
            aria-label="Dismiss checklist"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-slate-100 rounded-full h-2 mb-4 overflow-hidden">
        <div
          className={`h-2 rounded-full transition-all duration-500 ease-out ${
            allCompleted ? 'bg-emerald-600' : 'bg-indigo-600'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Steps Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {effectiveSteps.map((step) => {
          const Icon = STEP_ICONS[step.id] || Sparkles;
          return (
            <div
              key={step.id}
              data-testid={`onboarding-step-${step.id}`}
              onClick={() => handleStepClick(step)}
              className={`flex items-start gap-3 p-3 rounded-lg border transition text-left group cursor-pointer ${
                step.completed
                  ? 'bg-slate-50/60 border-slate-200/60 text-slate-500'
                  : 'bg-white border-slate-200/80 hover:border-indigo-300 hover:shadow-xs text-slate-800'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {step.completed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-300 group-hover:text-indigo-500 transition" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <Icon className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-500 transition shrink-0" />
                  <p
                    className={`font-semibold text-xs truncate ${
                      step.completed
                        ? 'line-through text-slate-400'
                        : 'text-slate-900 group-hover:text-indigo-600'
                    }`}
                  >
                    {step.title}
                  </p>
                </div>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {step.description}
                </p>
              </div>
              {!step.completed && (
                <ArrowRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-indigo-600 transition shrink-0 mt-1 opacity-0 group-hover:opacity-100" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
