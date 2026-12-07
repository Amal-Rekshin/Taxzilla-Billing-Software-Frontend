import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CalendarClock,
  Clock,
  Eye,
  FileBarChart,
  KeyRound,
  Lock,
  LogOut,
  Printer,
  Search,
  ShieldCheck,
  UserRound,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import logo from '../../assets/Taxzilla_logo.jpg';
import LiveExpiryCountdown from '../../components/common/LiveExpiryCountdown';
import BarLoader from '../../components/ui/bar-loader';
import { isSubDayExpiry, parseExpiryTargetMs } from '../../utils/expiryCountdown';
import { ReportAccessOverrideContext } from '../reports/ReportAccessContext';
import ReportsWorkspace from '../reports/ReportsWorkspace';
import { getReport, REPORT_CATEGORIES } from '../reports/reportCatalog';
import { loadFirmIntoReports } from './portalHydration';
import { portalState, sharedReportsApi, takeTokenFromUrl } from './sharedReportsApi';

const ROLE_LABELS = { SUPER_ADMIN: 'Super Admin', ADMIN: 'Admin', USER: 'User' };

const parseDateValue = (value) => {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const numeric = typeof value === 'number' || /^\d+$/.test(String(value).trim()) ? Number(value) : NaN;
  const d = Number.isFinite(numeric) ? new Date(numeric) : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

const formatDate = (value) => {
  const d = parseDateValue(value);
  if (!d) return '—';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (value) => {
  const d = parseDateValue(value);
  if (!d) return '—';
  const datePart = formatDate(d);
  const timePart = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  return `${datePart} at ${timePart}`;
};

const computeDaysLeft = (value) => {
  const d = parseDateValue(value);
  if (!d) return null;
  return Math.max(0, Math.ceil((d.getTime() - Date.now()) / 86_400_000));
};

/** Only the shared reports, grouped by the Reports module's own categories (catalog order). */
export function sharedCategories(reportKeys) {
  const shared = new Set(reportKeys || []);
  return REPORT_CATEGORIES.map((c) => ({ ...c, reports: c.reports.filter((r) => shared.has(r.id)) })).filter((c) => c.reports.length > 0);
}

/**
 * Accountant & CA portal (/shared/reports#t=<token>). Read-only: the report pages run against the link's snapshot,
 * every write is refused, and no Taxzilla login is used.
 */
export default function SharedReportsPortal() {
  const [phase, setPhase] = useState('loading'); // loading | passcode | ready | error
  const [error, setError] = useState(null);
  const [manifest, setManifest] = useState(null);
  const [firmId, setFirmId] = useState(null);
  const [passcode, setPasscode] = useState('');
  const [passcodeError, setPasscodeError] = useState('');
  const [busy, setBusy] = useState(false);
  const tokenRef = useRef(null);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const previousTitle = document.title;
    document.title = 'Shared reports · Taxzilla';
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex, nofollow';
    document.head.appendChild(robots);
    const referrer = document.createElement('meta');
    referrer.name = 'referrer';
    referrer.content = 'no-referrer';
    document.head.appendChild(referrer);
    return () => {
      document.title = previousTitle;
      robots.remove();
      referrer.remove();
    };
  }, []);

  const openFirm = useCallback(async (session, m) => {
    const firms = m?.firms || [];
    if (firms.length === 0) {
      setError({ code: 'NOTHING_SHARED', message: 'None of the shared firms are available any more. Ask the sender for a new link.' });
      setPhase('error');
      return;
    }
    const remembered = portalState.get('firm');
    const firm = firms.find((f) => f.id === remembered) || firms[0];
    const data = await sharedReportsApi.firmData(session, firm.id);
    await loadFirmIntoReports(firm.id, data?.datasets || {});
    portalState.set('firm', firm.id);
    setManifest(m);
    setFirmId(firm.id);
    setPhase('ready');
  }, []);

  const grant = useCallback(async (token, code) => {
    // A link opened right after it was created may still be preparing its data: wait and retry (every 5 s stays
    // well inside the access rate limit), for up to 3 minutes.
    const started = Date.now();
    let res;
    for (;;) {
      try {
        res = await sharedReportsApi.access(token, code);
        break;
      } catch (e) {
        if (e.code !== 'DATA_PREPARING' || Date.now() - started > 3 * 60_000) throw e;
        setPhase('preparing');
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    }
    if (res?.status === 'PASSCODE_REQUIRED') {
      setPhase('passcode');
      return;
    }
    portalState.set('session', res.sessionToken);
    portalState.set('expires', res.sessionExpiresAt);
    const m = await sharedReportsApi.manifest(res.sessionToken);
    await openFirm(res.sessionToken, m);
  }, [openFirm]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const fromUrl = takeTokenFromUrl();
      if (fromUrl) {
        portalState.set('link', fromUrl);
        portalState.clearSession();
        portalState.set('firm', null);
      }
      tokenRef.current = fromUrl || portalState.get('link');
      const session = portalState.get('session');
      try {
        if (session) {
          try {
            const m = await sharedReportsApi.manifest(session);
            if (!cancelled) await openFirm(session, m);
            return;
          } catch (e) {
            if (e.status !== 401) throw e;
            portalState.clearSession();
          }
        }
        if (!tokenRef.current) {
          setError({ code: 'NO_LINK', message: 'Open the link you received by email to view the shared reports.' });
          setPhase('error');
          return;
        }
        if (!cancelled) await grant(tokenRef.current, null);
      } catch (e) {
        if (!cancelled) {
          setError({ code: e.code, message: e.message });
          setPhase('error');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [grant, openFirm]);

  // While open, re-check the link every few minutes: a revoked, expired or updated link closes the reports.
  useEffect(() => {
    if (phase !== 'ready') return undefined;
    const timer = setInterval(async () => {
      const session = portalState.get('session');
      if (!session) return;
      try {
        await sharedReportsApi.manifest(session);
      } catch (e) {
        if (e.code === 'NETWORK') return;
        portalState.clearSession();
        setError({ code: e.code, message: e.status === 401 ? 'Your session has ended. Open the link from your email again.' : e.message });
        setPhase('error');
      }
    }, 5 * 60_000);
    return () => clearInterval(timer);
  }, [phase]);

  const submitPasscode = async (e) => {
    e.preventDefault();
    if (!passcode) {
      setPasscodeError('Enter the passcode you received from the sender.');
      return;
    }
    setBusy(true);
    setPasscodeError('');
    try {
      await grant(tokenRef.current, passcode);
      setPasscode('');
    } catch (err) {
      if (err.code === 'WRONG_PASSCODE') setPasscodeError(err.message);
      else {
        setError({ code: err.code, message: err.message });
        setPhase('error');
      }
    } finally {
      setBusy(false);
    }
  };

  const switchFirm = (id) => {
    if (id === firmId) return;
    portalState.set('firm', id);
    // A clean page load gives the report pages a fresh, single-firm data set.
    window.location.reload();
  };

  const leave = async () => {
    const session = portalState.get('session');
    portalState.clearSession();
    portalState.set('link', null);
    portalState.set('firm', null);
    if (session) await sharedReportsApi.logout(session);
    setManifest(null);
    setError({ code: 'SIGNED_OUT', message: 'You have closed the shared reports. Open the link from your email to view them again.' });
    setPhase('error');
  };

  if (phase === 'loading') return <PortalFrame><PortalMessage loading title="Opening the shared reports…" /></PortalFrame>;
  if (phase === 'preparing') {
    return (
      <PortalFrame>
        <PortalMessage loading title="Preparing the shared reports…"
          message="This link was created moments ago and its reports are still being prepared. They open automatically in a few seconds." />
      </PortalFrame>
    );
  }
  if (phase === 'error') return <PortalFrame><PortalMessage icon={AlertTriangle} tone="error" title={errorTitle(error?.code)} message={error?.message} /></PortalFrame>;
  if (phase === 'passcode') {
    return (
      <PortalFrame>
        <form onSubmit={submitPasscode} className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4" noValidate>
          <div className="flex items-center gap-3">
            <span className="h-10 w-10 rounded-xl bg-theme-purple-subtle text-theme-purple flex items-center justify-center"><KeyRound className="h-5 w-5" /></span>
            <div>
              <h1 className="text-base font-bold text-slate-900">Enter the passcode</h1>
              <p className="text-xs text-slate-500">The sender protected these reports with a passcode.</p>
            </div>
          </div>
          <div>
            <label htmlFor="share-passcode" className="block text-xs font-semibold text-slate-700 mb-1">Passcode</label>
            <input
              id="share-passcode"
              type="password"
              autoComplete="off"
              autoFocus
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              aria-invalid={Boolean(passcodeError)}
              aria-describedby={passcodeError ? 'share-passcode-error' : undefined}
              className="w-full h-11 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-theme-purple/30 focus:border-theme-purple"
            />
            {passcodeError && <p id="share-passcode-error" role="alert" className="mt-1.5 text-xs text-red-600">{passcodeError}</p>}
          </div>
          <button type="submit" disabled={busy} className="w-full h-11 rounded-lg bg-theme-purple text-white text-sm font-semibold hover:bg-theme-purple-dark disabled:opacity-60 cursor-pointer">
            {busy ? 'Checking…' : 'View reports'}
          </button>
        </form>
      </PortalFrame>
    );
  }

  return <PortalReady manifest={manifest} firmId={firmId} onSwitchFirm={switchFirm} onLeave={leave} />;
}

function errorTitle(code) {
  switch (code) {
    case 'LINK_EXPIRED': return 'This link has expired';
    case 'LINK_REVOKED': return 'This link has been revoked';
    case 'LINK_LIMIT_REACHED': return 'This link has reached its view limit';
    case 'LINK_LOCKED': return 'Too many wrong passcodes';
    case 'SIGNED_OUT': return 'Reports closed';
    case 'DATA_PREPARING': return 'The shared reports are still being prepared';
    case 'DATA_FAILED': return 'The shared reports are not ready';
    case 'NO_LINK':
    case 'LINK_INVALID': return 'Link not recognised';
    default: return 'The shared reports could not be opened';
  }
}

function PortalReady({ manifest, firmId, onSwitchFirm, onLeave }) {
  const firm = manifest.firms.find((f) => f.id === firmId) || manifest.firms[0];
  const categories = useMemo(() => sharedCategories(firm.reportKeys), [firm]);
  const sharedIds = useMemo(() => new Set(categories.flatMap((c) => c.reports.map((r) => r.id))), [categories]);
  const reportCount = sharedIds.size;
  const daysLeft = computeDaysLeft(manifest.expiresAt);
  const validUntilDate = formatDate(manifest.expiresAt);
  const expiresAtMs = parseExpiryTargetMs(manifest.expiresAt, daysLeft);
  const isLinkExpired = expiresAtMs !== null && expiresAtMs <= Date.now();
  const validUntilValue =
    isLinkExpired ? (
      `${validUntilDate} (Expired)`
    ) : isSubDayExpiry(manifest.expiresAt, daysLeft) ? (
      <>
        {validUntilDate} (
        <LiveExpiryCountdown target={manifest.expiresAt} daysRemaining={daysLeft} suffix=" left" expiredLabel="Expired" />)
      </>
    ) : daysLeft !== null ? (
      `${validUntilDate} (${daysLeft} day${daysLeft === 1 ? '' : 's'} left)`
    ) : (
      validUntilDate
    );
  const roleLabel = ROLE_LABELS[manifest.creator?.role] || manifest.creator?.role || '';
  const sharedByValue = manifest.creator?.name
    ? `${manifest.creator.name}${roleLabel ? ` (${roleLabel})` : ''}`
    : roleLabel || '—';
  const organizationValue = manifest.organizationName || firm?.name || '—';

  const [activeReportId, setActiveReportId] = useState(null);
  const [portalSearch, setPortalSearch] = useState('');
  const [zoom, setZoom] = useState(1);
  const navigateBackRef = useRef(null);
  const infoBarRef = useRef(null);
  const activeReport = activeReportId ? getReport(activeReportId) : null;

  const handleInfoBarWheel = (e) => {
    const el = infoBarRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0) {
      el.scrollLeft += e.deltaY;
    }
  };

  return (
    // The portal fills exactly the viewport: the header stays put and the report sidebar and the report content each
    // scroll on their own (ReportsWorkspace owns both scroll areas). Print releases the fixed height.
    <div className="h-dvh overflow-hidden flex flex-col bg-[#F8F9FB] text-slate-800 font-['Inter',system-ui,-apple-system,'Segoe_UI',sans-serif] print:h-auto print:overflow-visible">
      <header className="shrink-0 bg-white border-b border-slate-200 print:hidden">
        {/* Section A: Main Header */}
        <div
          data-testid="shared-portal-main-header"
          className="px-4 sm:px-6 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <img src={logo} alt="Taxzilla" className="h-9 w-auto rounded-lg object-cover shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-sm sm:text-[15px] font-bold text-slate-900 truncate" data-testid="shared-report-title">
                  {activeReport ? activeReport.title : 'Shared reports'}
                </h1>
                <span
                  data-testid="shared-access-status"
                  className="inline-flex items-center gap-1 rounded-full bg-theme-purple-subtle border border-theme-purple/25 px-2.5 py-0.5 text-[11px] font-bold text-theme-purple-dark shrink-0"
                >
                  <Lock className="h-3 w-3" />View Only
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate">
                For {manifest.recipientName || 'Recipient'}{manifest.caFirmName ? ` · ${manifest.caFirmName}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 max-w-full">
            {manifest.firms.length > 1 ? (
              <label className="flex items-center gap-2 text-xs text-slate-600 min-w-0">
                <span className="font-semibold hidden md:inline">Organisation</span>
                <select
                  aria-label="Select shared firm"
                  data-testid="shared-org-button"
                  value={firm.id}
                  onChange={(e) => onSwitchFirm(e.target.value)}
                  className="h-9 max-w-[10.5rem] sm:max-w-[14rem] px-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-800 truncate focus:outline-none focus:ring-2 focus:ring-theme-purple/30"
                >
                  {manifest.firms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </label>
            ) : (
              <span
                data-testid="shared-org-button"
                title={firm.name}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-slate-100 text-xs sm:text-sm font-semibold text-slate-700 max-w-[11rem] sm:max-w-[16rem] min-w-0"
              >
                <Building2 className="h-4 w-4 text-slate-500 shrink-0" />
                <span className="truncate">{firm.name}</span>
              </span>
            )}
            <button
              type="button"
              onClick={onLeave}
              aria-label="Close shared reports"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40 cursor-pointer shrink-0"
            >
              <LogOut className="h-4 w-4" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Section B: Shared Report Information Bar (Horizontally Scrollable) */}
        <div
          data-testid="shared-report-info-bar"
          className="border-t border-slate-100 bg-white px-4 sm:px-6 py-2"
        >
          <dl
            ref={infoBarRef}
            onWheel={handleInfoBarWheel}
            aria-label="Shared report information"
            className="shared-report-info text-xs pr-2"
          >
            <Fact icon={UserRound} label="Shared by" value={sharedByValue} />
            <Fact icon={Building2} label="Organisation" value={organizationValue} />
            <Fact icon={CalendarClock} label="Shared date" value={formatDateTime(manifest.createdAt)} />
            <Fact icon={Clock} label="Last updated" value={formatDateTime(manifest.dataAsOf)} />
            <Fact icon={ShieldCheck} label="Valid until" value={validUntilValue} />
          </dl>
        </div>

        {/* Section C: View-Only Viewer Toolbar */}
        <div
          data-testid="shared-portal-toolbar"
          className="px-4 sm:px-6 py-2 bg-theme-purple-subtle border-t border-slate-200 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-theme-purple-dark"
        >
          <div className="shared-report-info flex-1 min-w-0 !w-auto !gap-4 py-0.5">
            <span className="shared-report-info-item font-semibold"><Eye className="h-3.5 w-3.5 shrink-0" />View</span>
            <span className="shared-report-info-item">Read-only viewer: nothing can be created, edited, uploaded, or deleted.</span>
            <span className="shared-report-info-item"><FileBarChart className="h-3.5 w-3.5 shrink-0" />{reportCount} report{reportCount === 1 ? '' : 's'} in {categories.length} categor{categories.length === 1 ? 'y' : 'ies'}</span>
            {firm.gstin && <span className="shared-report-info-item">GSTIN {firm.gstin}</span>}
            {!firm.canExport && <span className="shared-report-info-item"><Lock className="h-3.5 w-3.5 shrink-0" />View only: downloads and printing are disabled</span>}
            {manifest.description && <span className="shared-report-info-item text-slate-600">“{manifest.description}”</span>}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeReportId && (
              <button
                type="button"
                onClick={() => navigateBackRef.current?.()}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />Back
              </button>
            )}
            <div className="relative md:hidden">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Search shared reports"
                value={portalSearch}
                onChange={(e) => setPortalSearch(e.target.value)}
                placeholder="Search reports..."
                className="h-8 w-44 pl-8 pr-2.5 rounded-md border border-slate-300 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-theme-purple/30"
              />
            </div>
            <div className="inline-flex items-center rounded-md border border-slate-300 bg-white overflow-hidden" role="group" aria-label="Zoom controls">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.1).toFixed(2))))}
                className="h-8 px-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                title="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="h-8 px-2 border-x border-slate-200 text-[11px] font-semibold text-slate-700 tabular-nums hover:bg-slate-50 cursor-pointer"
                title="Reset zoom to 100%"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
                className="h-8 px-2 text-slate-700 hover:bg-slate-50 cursor-pointer"
                title="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 min-h-0 min-w-0 flex relative" data-zoom={zoom} style={zoom !== 1 ? { zoom } : undefined}>
        <MemoryRouter initialEntries={['/reports']}>
          <PortalWorkspace
            firm={firm}
            watermarkText={manifest.watermarkText || ''}
            categories={categories}
            sharedIds={sharedIds}
            onActiveReportChange={setActiveReportId}
            navigateBackRef={navigateBackRef}
            externalSearch={portalSearch}
            onExternalSearchChange={setPortalSearch}
          />
        </MemoryRouter>
        {manifest.watermarkText && <Watermark text={manifest.watermarkText} />}
      </main>
    </div>
  );
}

function PortalWorkspace({ firm, watermarkText, categories, sharedIds, onActiveReportChange, navigateBackRef, externalSearch, onExternalSearchChange }) {
  return (
    <Routes>
      <Route path="/reports" element={<PortalReports firm={firm} watermarkText={watermarkText} categories={categories} sharedIds={sharedIds} onActiveReportChange={onActiveReportChange} navigateBackRef={navigateBackRef} externalSearch={externalSearch} onExternalSearchChange={onExternalSearchChange} />} />
      <Route path="/reports/:reportId" element={<PortalReports firm={firm} watermarkText={watermarkText} categories={categories} sharedIds={sharedIds} onActiveReportChange={onActiveReportChange} navigateBackRef={navigateBackRef} externalSearch={externalSearch} onExternalSearchChange={onExternalSearchChange} />} />
      <Route path="*" element={<PortalReports firm={firm} watermarkText={watermarkText} categories={categories} sharedIds={sharedIds} onActiveReportChange={onActiveReportChange} navigateBackRef={navigateBackRef} externalSearch={externalSearch} onExternalSearchChange={onExternalSearchChange} />} />
    </Routes>
  );
}

function PortalReports({ firm, watermarkText, categories, sharedIds, onActiveReportChange, navigateBackRef, externalSearch, onExternalSearchChange }) {
  const { reportId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const currentId = reportId && sharedIds.has(reportId) ? reportId : null;
  const currentRef = useRef(currentId);
  currentRef.current = currentId;

  useEffect(() => {
    onActiveReportChange?.(currentId);
  }, [currentId, onActiveReportChange]);

  useEffect(() => {
    if (!navigateBackRef) return;
    navigateBackRef.current = () => navigate('/reports');
  }, [navigate, navigateBackRef]);

  useEffect(() => {
    if (!currentId) return;
    const session = portalState.get('session');
    if (session) sharedReportsApi.event(session, { type: 'REPORT_VIEWED', reportKey: currentId, businessId: firm.id });
  }, [currentId, firm.id, location.key]);

  const access = useMemo(() => {
    const keys = new Set(categories.map((c) => c.key));
    return {
      readOnly: true,
      visibleCategories: categories,
      canViewCategory: (key) => keys.has(key),
      canViewReport: (id) => sharedIds.has(id),
      canExport: firm.canExport,
      // Printouts and PDFs carry the shared firm and the creator's watermark.
      firm: { id: firm.id, name: firm.name, gstin: firm.gstin },
      watermarkText,
      onEvent: (type, format) => {
        const session = portalState.get('session');
        if (session && currentRef.current) {
          sharedReportsApi.event(session, { type, reportKey: currentRef.current, businessId: firm.id, format });
        }
      },
    };
  }, [categories, sharedIds, firm, watermarkText]);

  return (
    <ReportAccessOverrideContext.Provider value={access}>
      <div
        className="flex-1 min-w-0 min-h-0 flex"
        onSubmitCapture={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <ReportsWorkspace
          reportId={currentId}
          externalSearch={externalSearch}
          onExternalSearchChange={onExternalSearchChange}
        />
      </div>
    </ReportAccessOverrideContext.Provider>
  );
}

function Fact({ icon: Icon, label, value }) {
  return (
    <div className="shared-report-info-item" data-testid={`shared-info-${label.toLowerCase().replace(/\s+/g, '-')}`}>
      <Icon className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
      <dt className="text-slate-500 font-medium">{label}:</dt>
      <dd className="font-semibold text-slate-800">{value}</dd>
    </div>
  );
}

function Watermark({ text }) {
  const cells = Array.from({ length: 24 });
  return (
    <div aria-hidden="true" className="pointer-events-none select-none fixed inset-0 z-40 overflow-hidden print:absolute" style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>
      <div className="absolute -inset-1/4 grid grid-cols-4 gap-x-16 gap-y-24 rotate-[-24deg] place-items-center">
        {cells.map((_, i) => (
          <span key={i} className="text-xl font-bold tracking-wide text-slate-900/[0.06] whitespace-nowrap">{text}</span>
        ))}
      </div>
    </div>
  );
}

function PortalFrame({ children }) {
  return (
    <div className="min-h-screen bg-[#F8F9FB] flex flex-col items-center justify-center gap-6 px-4 py-10 font-['Inter',system-ui,-apple-system,'Segoe_UI',sans-serif]">
      {/* <div className="flex items-center flex-col gap-2.5">
        <img src={logo} alt="Taxzilla" 
        className="h-15 rounded-lg object-contain"
         />
        <span className="text-base font-bold text-slate-900">Shared reports</span>
      </div> */}
      {children}
    </div>
  );
}

function PortalMessage({ icon: Icon, title, message, tone = 'info', loading = false }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-6 text-center space-y-3">
       <div className="flex items-center flex-col gap-2.5">
        <img src={logo} alt="Taxzilla" 
        className="h-15 rounded-lg object-contain"
         />
        <span className="text-base font-bold text-slate-900">Shared reports</span>
      </div>
      {loading ? (
        <BarLoader bars={7} barWidth={6} barHeight={36} speed={1.2} color="bg-theme-purple" className="py-1" />
      ) : (
        <span className={`mx-auto h-11 w-11 rounded-xl flex items-center justify-center ${tone === 'error' ? 'bg-red-50 text-red-600' : 'bg-theme-purple-subtle text-theme-purple'}`}>
          <Icon className="h-5 w-5" />
        </span>
      )}
      <h1 className="text-base font-bold text-slate-900">{title}</h1>
      {message && <p className="text-sm text-slate-600">{message}</p>}
    </div>
  );
}
