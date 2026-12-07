import React, { useState } from 'react';
import { AlertTriangle, AlertOctagon, Phone, Mail, Sparkles } from 'lucide-react';
import { useDashboardQuery } from '../hooks/useDashboardQuery';
import { useDashboardPermissions } from '../hooks/useDashboardPermissions';
import { dashboardApi } from '../api/dashboardApi';


export function PlanBanner({ className = '' }) {
  const { can } = useDashboardPermissions();
  const hasPlanPermission = can('dashboard.plan');

  const { data, isLoading, isError } = useDashboardQuery({
    widget: 'plan-status',
    queryFn: () => dashboardApi.getPlanStatus(),
    enabled: hasPlanPermission,
  });

  const [showContact, setShowContact] = useState(false);

  if (!hasPlanPermission || isLoading || isError || !data) {
    return null;
  }

  const {
    planName = 'Standard Plan',
    daysRemaining = 0,
    isExpired = false,
    urgency = 'NEUTRAL',
    supportEmail,
    supportPhone,
  } = data;

  // Show banner only when renewal is approaching or expired
  const shouldShow =
    isExpired ||
    urgency === 'CRITICAL' ||
    urgency === 'WARNING' ||
    daysRemaining < 7;

  if (!shouldShow) return null;

  let containerClass = 'border-indigo-100 bg-indigo-50/50 text-indigo-900';
  let badgeClass = 'bg-indigo-100 text-indigo-700 font-semibold';
  let title = `Plan: ${planName}`;
  let message = `Your subscription is active with ${daysRemaining} days remaining.`;
  let status = 'ACTIVE';
  let Icon = Sparkles;

  if (isExpired || urgency === 'CRITICAL') {
    containerClass = 'border-rose-300 bg-rose-50/90 text-rose-900';
    badgeClass = 'bg-rose-200 text-rose-900 font-bold';
    title = 'Subscription Expired';
    message = 'Your subscription has expired. Please contact support or your Super Admin to renew.';
    status = 'EXPIRED';
    Icon = AlertOctagon;
  } else if (urgency === 'WARNING') {
    containerClass = 'border-amber-300 bg-amber-50/90 text-amber-900';
    badgeClass = 'bg-amber-200 text-amber-900 font-bold';
    title = 'Subscription Expiring Soon';
    message = `Your ${planName} plan expires in ${daysRemaining} days. Contact support to renew before access is interrupted.`;
    status = 'EXPIRING';
    Icon = AlertTriangle;
  }

  const hasSupportContact = supportPhone || supportEmail;

  return (
    <div className={`rounded-xl border max-h- p-3.5 sm:p-4 text-xs shadow-xs transition ${containerClass} ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="p-1.5 rounded-lg bg-white shadow-xs shrink-0 mt-0.5">
            <Icon className="w-4 h-4 text-current" />
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded text-[10px] uppercase tracking-wider ${badgeClass}`}>
                {status}
              </span>
              <h4 className="font-bold text-xs sm:text-sm">{title}</h4>
            </div>
            <p className="text-[11px] leading-relaxed opacity-90">
              {message}
            </p>
          </div>
        </div>

        {hasSupportContact && (
          <button
            type="button"
            onClick={() => setShowContact(!showContact)}
            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-white text-slate-800 border border-slate-200 hover:bg-slate-50 transition shadow-xs cursor-pointer shrink-0"
          >
            {showContact ? 'Hide Support Contact' : 'Renewal Support'}
          </button>
        )}
      </div>

      {showContact && hasSupportContact && (
        <div className="mt-3 pt-3 border-t border-current/15 flex flex-wrap items-center gap-4 text-[11px]">
          <span className="font-medium opacity-80">
            Super Admin Support Contact:
          </span>

          {supportPhone && (
            <a href={`tel:${supportPhone}`} className="inline-flex items-center gap-1 font-semibold hover:underline">
              <Phone className="w-3 h-3" />
              {supportPhone}
            </a>
          )}

          {supportEmail && (
            <a href={`mailto:${supportEmail}`} className="inline-flex items-center gap-1 font-semibold hover:underline">
              <Mail className="w-3 h-3" />
              {supportEmail}
            </a>
          )}
        </div>
      )}
    </div>
  );
}

