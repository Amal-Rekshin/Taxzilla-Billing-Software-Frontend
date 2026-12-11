import React, { useEffect, useRef, useState } from 'react';
import { Lock, ArrowRight, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const MUTATION_BUTTON_RE =
  /\b(add|create|new|save|update|edit|delete|remove|import|upload|replace|adjust|collect|record|deposit|withdraw|repay|reverse|convert|bulk|apply|submit|activate|deactivate|suspend|unsuspend|reset|assign|unassign|revoke|extend|enable|disable|toggle|lock|unlock|duplicate|clone|restore|recover|sync|backup|archive|unarchive|merge|split|purge|wipe|generate|issue|post|pay|settle|refund|transfer|reconcile|approve|reject|verify|send|invite|resend|reply|resolve|escalate|reopen|publish|broadcast|retry|trigger|configure|void|mark\s+paid|cancel\s+(?:invoice|e-?invoice|bill|order|voucher|payment|return|challan|subscription|job|plan))\b/i;

const EXPLICIT_SAFE_RE =
  /\b((?:clear|reset)\s+(?:all\s+)?filters?|sign\s+out|log\s+out|logout|upgrade|choose\s+plan|renew\s+plan)\b/i;

const SAFE_CONTROL_RE =
  /\b(search|filter|clear|export|download|print|view|preview|close|next|prev|previous|page|sort|expand|collapse|refresh|reload|tab|copy)\b/i;

function isControlTextSafe(text) {
  if (!text) return false;
  if (EXPLICIT_SAFE_RE.test(text)) return true;
  if (MUTATION_BUTTON_RE.test(text)) return false;
  return SAFE_CONTROL_RE.test(text);
}

function getControlLabel(ctrl) {
  return `${ctrl.textContent || ''} ${ctrl.getAttribute('title') || ''} ${ctrl.getAttribute('aria-label') || ''}`.trim();
}

function shouldIgnoreNode(node) {
  if (!node || typeof node.closest !== 'function') return true;
  return Boolean(
    node.closest('[data-taxzilla-allow-readonly="true"]') ||
      node.closest('[data-testid="signout-confirm-modal"]') ||
      node.closest('[data-testid="read-only-mode-banner"]') ||
      node.closest('[data-testid="readonly-upgrade-toast"]')
  );
}

function isPortalOverlayRoot(node, guardEl) {
  if (!node || node.nodeType !== 1 || !guardEl) return false;
  if (node === guardEl || node.contains(guardEl) || guardEl.contains(node)) return false;
  if (shouldIgnoreNode(node)) return false;
  const tag = node.tagName;
  if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK') return false;
  return Boolean(
    node.getAttribute('role') === 'dialog' ||
      node.getAttribute('role') === 'menu' ||
      node.getAttribute('aria-modal') === 'true' ||
      node.classList?.contains('fixed') ||
      node.querySelector?.('[role="dialog"], [role="menu"], [aria-modal="true"], button, form')
  );
}

/**
 * Wraps operational workspace pages in Read-Only Mode:
 * - Keeps search, filters, pagination, views, and downloads active.
 * - Intercepts and disables create/edit/delete/bulk/import/settings-save/state-change actions and shows an upgrade prompt.
 */
export default function ReadOnlyPageGuard({ children, isReadOnlyOverride, customReadOnlyMessage }) {
  const { isReadOnlyMode, isSuperAdmin, accountType } = useAuth();
  const readOnly = isReadOnlyOverride !== undefined ? Boolean(isReadOnlyOverride) : Boolean(isReadOnlyMode);
  const containerRef = useRef(null);
  const navigate = useNavigate();
  const [upgradePrompt, setUpgradePrompt] = useState(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !readOnly) return;

    const getPortalRoots = () => {
      if (typeof document === 'undefined' || !document.body) return [];
      return Array.from(document.body.children).filter((child) => isPortalOverlayRoot(child, el));
    };

    const isGuardedTarget = (target) => {
      if (!target || shouldIgnoreNode(target)) return false;
      if (el.contains(target)) return true;
      return getPortalRoots().some((root) => root.contains(target));
    };

    const markRootControls = (root) => {
      if (!root || typeof root.querySelectorAll !== 'function') return;
      const controls = root.querySelectorAll(
        'button, [role="button"], [role="switch"], [role="menuitem"], input[type="submit"]'
      );
      controls.forEach((ctrl) => {
        if (shouldIgnoreNode(ctrl)) return;
        const text = getControlLabel(ctrl);
        const isSwitch = ctrl.getAttribute('role') === 'switch' && !ctrl.closest('[data-report-filters]');
        const isSafeControl = !isSwitch && isControlTextSafe(text);
        if (!isSafeControl && (isSwitch || MUTATION_BUTTON_RE.test(text) || ctrl.type === 'submit')) {
          ctrl.setAttribute('aria-disabled', 'true');
          ctrl.dataset.taxzillaReadonlyBlocked = 'true';
          ctrl.classList.add('opacity-60', 'cursor-not-allowed');
        }
      });
    };

    const markAll = () => {
      markRootControls(el);
      getPortalRoots().forEach(markRootControls);
    };

    markAll();
    const observer = new MutationObserver(markAll);
    observer.observe(el, { childList: true, subtree: true });
    const bodyObserver =
      typeof document !== 'undefined' && document.body
        ? new MutationObserver(markAll)
        : null;
    bodyObserver?.observe(document.body, { childList: true, subtree: true });

    const handleClickCapture = (e) => {
      const target = e.target?.closest?.('button, [role="button"], [role="switch"], [role="menuitem"], input[type="submit"], form');
      if (!target || !isGuardedTarget(target)) return;
      const text = getControlLabel(target);
      if (isControlTextSafe(text) && target.dataset?.taxzillaReadonlyBlocked !== 'true') return;
      const isBlockedSwitch = target.getAttribute?.('role') === 'switch' && !target.closest('[data-report-filters]');
      if (
        target.dataset?.taxzillaReadonlyBlocked === 'true' ||
        target.getAttribute?.('aria-disabled') === 'true' ||
        isBlockedSwitch ||
        MUTATION_BUTTON_RE.test(text)
      ) {
        e.preventDefault();
        e.stopPropagation();
        setUpgradePrompt(customReadOnlyMessage || 'Your plan has expired. Your existing data is safe. Purchase a plan to restore full access.');
      }
    };

    const handleSubmitCapture = (e) => {
      const form = e.target;
      if (!isGuardedTarget(form)) return;
      const submitter = e.submitter;
      if (submitter && !shouldIgnoreNode(submitter) && isControlTextSafe(getControlLabel(submitter))) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      setUpgradePrompt(customReadOnlyMessage || 'Your account is in Read-Only Mode. Purchase a subscription plan to save changes.');
    };

    document.addEventListener('click', handleClickCapture, true);
    document.addEventListener('submit', handleSubmitCapture, true);

    return () => {
      observer.disconnect();
      bodyObserver?.disconnect();
      document.removeEventListener('click', handleClickCapture, true);
      document.removeEventListener('submit', handleSubmitCapture, true);
    };
  }, [readOnly]);

  if (!readOnly) {
    return children;
  }

  return (
    <div ref={containerRef} data-testid="read-only-page-guard" className="relative flex-1 flex flex-col min-h-0">
      {upgradePrompt && (
        <div
          role="alert"
          data-testid="readonly-upgrade-toast"
          className="fixed bottom-5 right-5 z-100 max-w-md bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-3 text-xs"
        >
          <Lock className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="flex-1">
            <div className="font-bold text-amber-300">Read-Only Mode</div>
            <div className="text-slate-200 mt-0.5">{upgradePrompt}</div>
          </div>
          <button
            type="button"
            data-taxzilla-allow-readonly="true"
            onClick={() => {
              setUpgradePrompt(null);
              const target = isSuperAdmin || accountType === 'SUPER_ADMIN' ? '/super-admin/plans' : '/plans';
              navigate(target);
            }}
            className="px-3 py-1.5 rounded-lg bg-[#753C8D] hover:bg-[#602e75] text-white font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <span>Upgrade</span>
            <ArrowRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            data-taxzilla-allow-readonly="true"
            onClick={() => setUpgradePrompt(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {children}
    </div>
  );
}
