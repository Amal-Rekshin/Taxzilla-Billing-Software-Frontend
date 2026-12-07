import { AlertTriangle, ArrowLeft, ChevronDown, ChevronUp, Home, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import brandLogo from '../../assets/login_brand_logo.png';

/**
 * ErrorPageView
 * 
 * Beautifully matches the Taxzilla 404 & Page Loading Error design:
 * - Taxzilla Accounts Solutions ® brand header
 * - Custom sad-document SVG illustration with magnifying glass, leaves, and accents
 * - "Oops! Page not found" or "Oops! Page loading error" typography
 * - Solid purple "Back to Home" primary button
 * - Clean "← Go Back" link
 * - Optional Retry button and expandable technical details when used as an error boundary fallback.
 */
// Error boundaries can render this outside the Router; the router-aware wrapper is chosen once per mount
// (whether a Router is above never changes for a mounted component), so hook order stays fixed.
export default function ErrorPageView(props) {
  return useInRouterContext() ? <ErrorPageViewInRouter {...props} /> : <ErrorPageViewBody {...props} navigate={null} />;
}

function ErrorPageViewInRouter(props) {
  const navigate = useNavigate();
  return <ErrorPageViewBody {...props} navigate={navigate} />;
}

function ErrorPageViewBody({
  navigate,
  type = '404', // '404' | 'error'
  title,
  message,
  error = null,
  onRetry = null,
  onBackToHome = null,
  onGoBack = null,
}) {
  const [showDetails, setShowDetails] = useState(false);


  const handleBackToHome = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (typeof onRetry === 'function') {
      try { onRetry(); } catch {}
    }
    if (typeof onBackToHome === 'function') {
      try {
        onBackToHome();
        return;
      } catch {}
    }
    try {
      if (navigate && window.location.pathname !== '/home') {
        navigate('/home');
        return;
      }
    } catch {}
    window.location.href = '/home';
  };

  const handleGoBack = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (typeof onRetry === 'function') {
      try { onRetry(); } catch {}
    }
    if (typeof onGoBack === 'function') {
      try {
        onGoBack();
        return;
      } catch {}
    }
    try {
      if (navigate && window.history.length > 1) {
        navigate(-1);
        return;
      }
    } catch {}
    try {
      if (window.history.length > 1) {
        window.history.back();
        return;
      }
    } catch {}
    window.location.href = '/home';
  };

  const isErrorType = type === 'error' || Boolean(error);
  const displayTitlePrefix = 'Oops!';
  const displayTitleSuffix = title || (isErrorType ? 'Page loading error' : 'Page not found');
  const displayMessage =
    message ||
    (isErrorType
      ? 'An unexpected error occurred while loading this page. Please try again or return to Home.'
      : 'The page you’re looking for doesn’t exist or may have moved.');

  return (
    <div className="relative min-h-[550px] h-full w-full flex-1 flex flex-col items-center justify-center p-6 bg-gradient-to-b from-white via-slate-50/60 to-purple-50/30 overflow-hidden font-sans select-none">
      {/* Decorative Background Elements */}
      {/* Top-left soft lavender bubble */}
      <div className="absolute -top-12 -left-12 w-56 h-56 bg-purple-100/50 rounded-full blur-3xl pointer-events-none" />
      {/* Bottom-left soft mint bubble */}
      <div className="absolute -bottom-12 -left-12 w-52 h-52 bg-emerald-100/40 rounded-full blur-3xl pointer-events-none" />
      {/* Bottom-right soft lavender wave */}
      <div className="absolute -bottom-16 -right-16 w-64 h-64 bg-purple-100/40 rounded-full blur-3xl pointer-events-none" />

      {/* Top-Right Decorative Dot Grid */}
      <div
        className="absolute top-8 right-8 hidden sm:grid grid-cols-4 gap-2.5 opacity-35 pointer-events-none"
        aria-hidden="true"
      >
        {Array.from({ length: 16 }).map((_, i) => (
          <span key={i} className="w-1.5 h-1.5 rounded-full bg-purple-400" />
        ))}
      </div>

      {/* Main Content Card Container */}
      <div className="relative z-10 w-full max-w-lg flex flex-col items-center text-center px-4 py-6">
        {/* Brand Logo Header */}
        <div className="mb-4 sm:mb-6">
          <img
            src={brandLogo}
            alt="Taxzilla Accounts Solutions"
            className="h-14 sm:h-16 w-auto object-contain mx-auto drop-shadow-2xs"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        </div>

        {/* Custom Error Illustration (Sad Document with Magnifying Glass & Decorative Accents) */}
        <div className="relative w-64 sm:w-72 h-52 sm:h-56 mx-auto mb-6 flex items-center justify-center">
          <svg
            className="w-full h-full"
            viewBox="0 0 320 260"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Ground Shadow */}
            <ellipse cx="160" cy="230" rx="96" ry="12" fill="#F3E8FF" opacity="0.85" />
            <ellipse cx="160" cy="228" rx="68" ry="7" fill="#E9D5FF" opacity="0.5" />

            {/* Lavender background cloud */}
            <path
              d="M 90 100 C 65 75, 75 40, 120 42 C 160 38, 205 50, 230 80 C 260 115, 245 178, 205 195 C 150 215, 100 180, 90 100 Z"
              fill="#F5F3FF"
            />

            {/* Bottom-left Sprout / Green Leaves */}
            <path
              d="M 86 210 C 72 192, 76 165, 96 170 C 96 188, 91 206, 86 210 Z"
              fill="#86EFAC"
            />
            <path
              d="M 98 210 C 95 192, 105 178, 116 185 C 116 196, 108 206, 98 210 Z"
              fill="#4ADE80"
            />

            {/* Left side dashed speech loop */}
            <path
              d="M 88 152 C 64 142, 58 116, 78 116 C 96 116, 96 140, 74 140"
              fill="none"
              stroke="#22C55E"
              strokeWidth="2.5"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />

            {/* Right side dashed accent loop */}
            <path
              d="M 234 125 C 256 125, 262 145, 246 156 C 230 164, 224 150, 240 142"
              fill="none"
              stroke="#22C55E"
              strokeWidth="2.5"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />

            {/* Accent slashes/bursts around the document */}
            <line x1="218" y1="74" x2="226" y2="87" stroke="#753C8D" strokeWidth="3" strokeLinecap="round" />
            <line x1="234" y1="84" x2="242" y2="92" stroke="#753C8D" strokeWidth="3" strokeLinecap="round" />
            <line x1="102" y1="182" x2="114" y2="187" stroke="#753C8D" strokeWidth="3" strokeLinecap="round" />

            {/* Main Sheet of Paper (Document with Folded Corner) */}
            <g transform="rotate(-3 160 145)">
              {/* Document Base */}
              <path
                d="M 125 76 L 195 76 L 216 97 L 216 196 A 16 16 0 0 1 200 212 L 135 212 A 16 16 0 0 1 119 196 L 119 92 A 16 16 0 0 1 135 76 Z"
                fill="#FFFFFF"
                stroke="#753C8D"
                strokeWidth="4"
                strokeLinejoin="round"
              />

              {/* Folded Top-Right Corner */}
              <path
                d="M 195 76 L 195 97 L 216 97 Z"
                fill="#753C8D"
                stroke="#753C8D"
                strokeWidth="2"
              />

              {/* Sad Face Inside Document */}
              {/* Left Eye */}
              <circle cx="152" cy="122" r="4.5" fill="#753C8D" />
              {/* Right Eye */}
              <circle cx="180" cy="120" r="4.5" fill="#753C8D" />
              {/* Downturned Sad Mouth */}
              <path
                d="M 152 144 Q 166 132 180 142"
                fill="none"
                stroke="#753C8D"
                strokeWidth="4"
                strokeLinecap="round"
              />

              {/* Placeholder text lines */}
              <line
                x1="140"
                y1="164"
                x2="194"
                y2="162"
                stroke="#E2E8F0"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <line
                x1="140"
                y1="178"
                x2="182"
                y2="176"
                stroke="#E2E8F0"
                strokeWidth="5"
                strokeLinecap="round"
              />
            </g>

            {/* Overlapping Green Magnifying Glass */}
            <g>
              {/* Outer circle */}
              <circle
                cx="208"
                cy="180"
                r="25"
                fill="#FFFFFF"
                stroke="#22C55E"
                strokeWidth="6"
              />
              {/* Inner soft highlight tint */}
              <circle cx="204" cy="177" r="16" fill="#DCFCE7" opacity="0.65" />
              <path
                d="M 199 173 A 8 8 0 0 1 209 173"
                fill="none"
                stroke="#16A34A"
                strokeWidth="2.5"
                strokeLinecap="round"
                opacity="0.8"
              />
              {/* Green handle */}
              <line
                x1="225"
                y1="198"
                x2="242"
                y2="215"
                stroke="#22C55E"
                strokeWidth="7"
                strokeLinecap="round"
              />
            </g>
          </svg>
        </div>

        {/* Primary Heading */}
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight mb-2 leading-tight">
          <span className="text-[#753C8D]">{displayTitlePrefix} </span>
          <span className="text-[#1E1B4B]">{displayTitleSuffix}</span>
        </h1>

        {/* Subtitle Message */}
        <p className="text-sm sm:text-base text-slate-500 font-medium max-w-md mx-auto mb-6 leading-relaxed">
          {displayMessage}
        </p>

        {/* Action Buttons */}
        <div className="flex flex-col items-center gap-3 w-full max-w-xs">
          {/* Primary Action: Back to Home */}
          <button
            type="button"
            onClick={handleBackToHome}
            className="w-full flex items-center justify-center gap-2.5 py-3 px-6 bg-[#753C8D] hover:bg-[#632D78] active:scale-[0.99] text-white font-bold text-sm rounded-xl shadow-md transition-all duration-150 cursor-pointer"
          >
            <Home className="w-4 h-4 stroke-[2.4]" />
            <span>Back to Home</span>
          </button>

          {/* Secondary Action: Go Back or Try Again */}
          <div className="flex items-center justify-center gap-4 pt-1">
            <button
              type="button"
              onClick={handleGoBack}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#753C8D] hover:text-[#522165] underline underline-offset-4 cursor-pointer transition"
            >
              <ArrowLeft className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Go Back</span>
            </button>

            {isErrorType && onRetry && (
              <>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-600 hover:text-emerald-700 underline underline-offset-4 cursor-pointer transition"
                >
                  <RotateCcw className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Try Again</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Optional Collapsible Technical Error Details only for Developers */}
        {error && typeof window !== 'undefined' && (sessionStorage.getItem('taxzilla_dev_view_as_token') || localStorage.getItem('taxzilla_account_type') === 'DEVELOPER') && (
          <div className="mt-8 w-full max-w-md text-left">
            <button
              type="button"
              onClick={() => setShowDetails(!showDetails)}
              className="flex items-center justify-between w-full text-[11px] font-bold text-slate-400 hover:text-slate-600 px-3 py-1.5 rounded-lg border border-slate-200 bg-white/70 transition cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                Technical Details
              </span>
              {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {showDetails && (
              <div className="mt-2 p-3 bg-slate-900 text-slate-100 rounded-lg text-xs font-mono overflow-x-auto shadow-inner border border-slate-800">
                <p className="font-bold text-rose-400 mb-1">{error.toString()}</p>
                {error.stack && (
                  <pre className="text-[10px] text-slate-400 whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto">
                    {error.stack}
                  </pre>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Export named alias for 404 page
export const NotFoundPage = ErrorPageView;
