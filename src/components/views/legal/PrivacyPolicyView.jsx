import {
  Building,
  ChevronRight,
  Clock,
  Database,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Users
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import LegalFooter from './LegalFooter';
import LegalHeader from './LegalHeader';

export default function PrivacyPolicyView() {
  const [activeSection, setActiveSection] = useState('introduction');

  useEffect(() => {
    // Set SEO Document Title & Meta Description
    document.title = 'Privacy Policy | Taxzilla – Multi-Tenant Accounting Platform';
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.name = 'description';
      document.head.appendChild(metaDesc);
    }
    metaDesc.content =
      'Taxzilla Privacy Policy: Comprehensive disclosure on business entity data, personal information, GST invoice records, WhatsApp communication encryption, and DPDP compliance.';

    // Scroll to section from hash if provided
    if (window.location.hash) {
      const id = window.location.hash.replace('#', '');
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
        setActiveSection(id);
      }
    } else {
      window.scrollTo(0, 0);
    }

    const sectionIds = [
      'introduction',
      'information-we-collect',
      'personal-information',
      'business-firm-information',
      'invoice-transaction-data',
      'account-authentication-information',
      'how-we-use-information',
      'data-storage-security',
      'data-sharing-third-parties',
      'whatsapp-integration-data',
      'payment-gateway-information',
      'cookies-tracking-technologies',
      'data-retention',
      'user-rights-data-deletion',
      'childrens-privacy',
      'changes-to-privacy-policy',
      'contact-information',
    ];

    let observer = null;
    if (typeof window !== 'undefined' && typeof window.IntersectionObserver === 'function') {
      try {
        observer = new window.IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              if (entry.isIntersecting) {
                setActiveSection(entry.target.id);
              }
            });
          },
          {
            rootMargin: '-100px 0px -60% 0px',
            threshold: 0,
          }
        );

        sectionIds.forEach((id) => {
          const el = document.getElementById(id);
          if (el) observer.observe(el);
        });
      } catch {
        // Fallback gracefully
      }
    }

    return () => {
      if (observer) {
        observer.disconnect();
      }
    };
  }, []);

  const tocItems = [
    { id: 'introduction', title: '1. Introduction' },
    { id: 'information-we-collect', title: '2. Information We Collect' },
    { id: 'personal-information', title: '3. Personal Information' },
    { id: 'business-firm-information', title: '4. Business and Firm Information' },
    { id: 'invoice-transaction-data', title: '5. Invoice and Transaction Data' },
    { id: 'account-authentication-information', title: '6. Account and Authentication Information' },
    { id: 'how-we-use-information', title: '7. How We Use Your Information' },
    { id: 'data-storage-security', title: '8. Data Storage and Security' },
    { id: 'data-sharing-third-parties', title: '9. Data Sharing and Third-Party Services' },
    { id: 'whatsapp-integration-data', title: '10. WhatsApp Integration and Communication Data' },
    { id: 'payment-gateway-information', title: '11. Payment Gateway Information' },
    { id: 'cookies-tracking-technologies', title: '12. Cookies and Tracking Technologies' },
    { id: 'data-retention', title: '13. Data Retention' },
    { id: 'user-rights-data-deletion', title: '14. User Rights and Data Deletion' },
    { id: 'childrens-privacy', title: '15. Children’s Privacy' },
    { id: 'changes-to-privacy-policy', title: '16. Changes to This Privacy Policy' },
    { id: 'contact-information', title: '17. Contact Information' },
  ];

  const scrollToSection = (e, id) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
      setActiveSection(id);
      window.history.pushState(null, '', `#${id}`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans selection:bg-[#753C8D]/15 selection:text-[#753C8D]">
      <LegalHeader activeDoc="privacy" />

      <main className="flex-1 flex flex-col">
        {/* Hero Header */}
        <header className="bg-linear-to-b from-white via-emerald-50/20 to-slate-50 border-b border-slate-200/80 pt-10 pb-12 sm:pt-14 sm:pb-16">
          <div className=" max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-7xl">
              {/* Top Tag & Status */}
              <div className="flex flex-wrap items-center gap-2 mb-4 text-xs font-medium">
                <span className="px-2.5 py-1 rounded-md text-[11px] font-extrabold uppercase tracking-wider bg-[#85C041] text-slate-900">
                  Privacy Framework
                </span>
                <span className="text-slate-400 select-none hidden sm:inline" aria-hidden="true">&bull;</span>
                <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden="true"></span>
                  <span>Draft – For Review</span>
                </span>
                <span className="text-slate-400 select-none hidden sm:inline" aria-hidden="true">&bull;</span>
                <span className="text-xs text-slate-500 font-medium">
                  Last Updated: <time dateTime="2026-11-18">November 18, 2026</time>
                </span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight">
                Privacy Policy
              </h1>

              <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed font-normal">
                Taxzilla is committed to transparency, cryptographic security, and responsible data guardianship. This policy details how we handle personal identity records, corporate firm credentials, GST transaction ledgers, WhatsApp communications, and user privacy rights.
              </p>

              {/* Document Meta Row */}
              <div className="mt-6 pt-6 border-t border-slate-200/70 flex flex-wrap items-center gap-6 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#753C8D]" />
                  <span>Reading Time: ~14 minutes</span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#85C041]" />
                  <span>Compliance: DPDP Act 2023 & Information Technology Act</span>
                </div>
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-slate-500" />
                  <span>Isolation: Multi-Tenant Zero Cross-Contamination</span>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content Layout */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 flex-1 w-full">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">

            {/* Sticky Table of Contents (Desktop) */}
            <aside className="hidden lg:block lg:col-span-4 xl:col-span-3" aria-label="Table of contents" role="complementary">
              <div className="sticky top-24 space-y-6">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                      <Lock className="w-4 h-4 text-[#753C8D]" />
                      <span>Table of Contents</span>
                    </h2>
                    <span className="text-[10px] font-bold text-slate-400">17 Sections</span>
                  </div>

                  <nav aria-label="Table of contents" className="space-y-1 max-h-[calc(100vh-14rem)] overflow-y-auto pr-1">
                    {tocItems.map((item) => {
                      const isActive = activeSection === item.id;
                      return (
                        <a
                          key={item.id}
                          href={`#${item.id}`}
                          onClick={(e) => scrollToSection(e, item.id)}
                          className={`group flex items-start gap-2 py-1.5 px-2.5 rounded-lg text-xs font-medium transition-all ${isActive
                            ? 'bg-purple-50 text-[#753C8D] font-bold shadow-xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                            }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 transition-colors ${isActive ? 'bg-[#753C8D]' : 'bg-slate-300 group-hover:bg-slate-400'
                              }`}
                          />
                          <span className="leading-snug">{item.title}</span>
                        </a>
                      );
                    })}
                  </nav>
                </div>

                {/* Data Protection Help Card */}
                <div className="bg-linear-to-br from-slate-900 to-slate-800 rounded-2xl p-5 text-white shadow-xs space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                    <ShieldCheck className="w-4 h-4 text-[#85C041]" />
                    <span>Data Protection Officer</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Have inquiries regarding privacy rights, data export files, or statutory deletion?
                  </p>
                  <a
                    href="mailto:info@taxzilla.in"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#85C041] hover:text-green-300 transition"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>info@taxzilla.in</span>
                  </a>
                </div>
              </div>
            </aside>

            {/* Document Body */}
            <div id="main-content" className="lg:col-span-8 xl:col-span-9 space-y-12">

              {/* Mobile TOC Quick Accordion */}
              <nav className="lg:hidden bg-white rounded-2xl border border-slate-200 p-4 shadow-xs" aria-label="Mobile table of contents">
                <details className="group">
                  <summary className="flex items-center justify-between cursor-pointer list-none text-xs font-bold text-slate-900">
                    <span className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-[#753C8D]" />
                      <span>Jump to Section ({tocItems.length} topics)</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-open:rotate-90 transition-transform" />
                  </summary>
                  <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5 max-h-60 overflow-y-auto">
                    {tocItems.map((item) => (
                      <a
                        key={item.id}
                        href={`#${item.id}`}
                        onClick={(e) => scrollToSection(e, item.id)}
                        className="block text-xs py-1 px-2 rounded-md text-slate-600 hover:text-[#753C8D] hover:bg-purple-50"
                      >
                        {item.title}
                      </a>
                    ))}
                  </div>
                </details>
              </nav>

              {/* 1. Introduction */}
              <section id="introduction" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 01</span>
                  <span>•</span>
                  <span>Foundational Commitment</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  1. Introduction
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    At <strong>Taxzilla</strong> (&quot;we&quot;, &quot;us&quot;, or &quot;our&quot;), protecting the privacy, security, and integrity of our users&apos; business and personal data is central to our mission. As an enterprise multi-tenant accounting and GST compliance SaaS platform, we process sensitive commercial records, customer directories, financial ledgers, and authentication data.
                  </p>
                  <p>
                    This Privacy Policy delineates the types of information we collect, how it is processed and secured, the boundaries of third-party integrations, and the legal rights available to you under the <strong>Digital Personal Data Protection Act, 2023 (DPDP Act)</strong>, the <strong>Information Technology Act, 2000</strong>, and applicable regulatory frameworks.
                  </p>
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-emerald-950 text-xs leading-relaxed">
                    <strong>Strict Non-Commercialization Pledge:</strong> Taxzilla does NOT monetize, sell, lease, or broker your company data, financial ledgers, party address books, or transaction figures to data brokers, ad networks, or unauthorized third parties.
                  </div>
                </div>
              </section>

              {/* 2. Information We Collect */}
              <section id="information-we-collect" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 02</span>
                  <span>•</span>
                  <span>Data Classification</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  2. Information We Collect
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    We collect information strictly necessary to provision, authenticate, operate, and enhance the Taxzilla billing and accounting suite. This data falls into four distinct functional tiers:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-1">
                        <Users className="w-3.5 h-3.5 text-[#753C8D]" />
                        <span>1. Personal User Data</span>
                      </span>
                      <p className="text-xs text-slate-600">
                        Operator names, authorized email addresses, mobile numbers, and encrypted security credentials.
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-1">
                        <Building className="w-3.5 h-3.5 text-[#85C041]" />
                        <span>2. Firm & Legal Entity Data</span>
                      </span>
                      <p className="text-xs text-slate-600">
                        Business legal titles, GSTIN numbers, state codes, registered operational addresses, and banking disbursement details.
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-1">
                        <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
                        <span>3. Invoice & Financial Ledgers</span>
                      </span>
                      <p className="text-xs text-slate-600">
                        Customer & vendor profiles, line item descriptions, HSN/SAC codes, CGST/SGST/IGST tax rates, and voucher summaries.
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5 mb-1">
                        <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                        <span>4. System & Security Metadata</span>
                      </span>
                      <p className="text-xs text-slate-600">
                        IP addresses, login timestamps, device user-agents, JWT session identifiers, and immutable audit logs.
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* 3. Personal Information */}
              <section id="personal-information" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 03</span>
                  <span>•</span>
                  <span>Individual Operator Data</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  3. Personal Information
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    When a Super Admin, Firm Admin, or operational staff member creates an account or is invited to a tenant firm, we gather:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Full Legal Name:</strong> Used for account personalization, role identification, and transaction author signatures on invoices.
                    </li>
                    <li>
                      <strong>Email Address:</strong> Used as the primary unique username identifier, for secure password reset links, invitations, and billing alerts.
                    </li>
                    <li>
                      <strong>Mobile Phone Number (+91 Format):</strong> Stored for account verification, administrative two-factor authentication, and direct customer support communications.
                    </li>
                    <li>
                      <strong>Designation & Role:</strong> Used to map appropriate RBAC permission masks (e.g. Developer, Owner, Super Admin, Firm Admin, Staff).
                    </li>
                  </ul>
                </div>
              </section>

              {/* 4. Business and Firm Information */}
              <section id="business-firm-information" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 04</span>
                  <span>•</span>
                  <span>Corporate Identifiers</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  4. Business and Firm Information
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    To enable automated GST calculations and legally compliant billing formats, firms register corporate attributes within their tenant space:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Firm / Trade Name:</strong> Legal commercial name displayed on header of sales vouchers and tax documents.
                    </li>
                    <li>
                      <strong>Goods and Services Tax Identification Number (GSTIN):</strong> Valid 15-character alphanumeric identifier used to validate place of supply, interstate vs. intrastate tax splits, and GSTR reporting.
                    </li>
                    <li>
                      <strong>State & State Code (e.g., 33 for Tamil Nadu, 29 for Karnataka):</strong> Critical statutory parameter for determining CGST + SGST vs. IGST levy.
                    </li>
                    <li>
                      <strong>Registered Address & Postal Code:</strong> Disclosed on invoice dispatch headers.
                    </li>
                    <li>
                      <strong>Bank Account & IFSC Codes:</strong> Optional payment details configured by the firm to print on invoice footers for client NEFT/RTGS/UPI settlements.
                    </li>
                  </ul>
                </div>
              </section>

              {/* 5. Invoice and Transaction Data */}
              <section id="invoice-transaction-data" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 05</span>
                  <span>•</span>
                  <span>Accounting Records</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  5. Invoice and Transaction Data
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    The core function of Taxzilla involves hosting your day-to-day commercial vouchers. This includes:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Party Directories:</strong> Customer and vendor contact names, billing/shipping addresses, GST numbers, and opening balances.
                    </li>
                    <li>
                      <strong>Item Masters:</strong> Product/service descriptions, unit of measure (UOM), HSN/SAC classifications, default selling prices, and purchase costs.
                    </li>
                    <li>
                      <strong>Transaction Vouchers:</strong> Invoice serial numbers, dates of supply, discounts, taxable amounts, tax splits, total round-offs, payment receipts, and balance dues.
                    </li>
                  </ul>
                  <p className="text-xs text-slate-500">
                    This data belongs exclusively to your firm. Taxzilla processes this information strictly under your instructions to generate documents, render analytics, and maintain financial books.
                  </p>
                </div>
              </section>

              {/* 6. Account and Authentication Information */}
              <section id="account-authentication-information" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 06</span>
                  <span>•</span>
                  <span>Credentials & Tokens</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  6. Account and Authentication Information
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    To prevent unauthorized access and verify identity across all application sessions:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Passwords:</strong> Stored strictly in irreversibly salted and hashed cryptographic formats using industry-standard BCrypt algorithms. Taxzilla staff cannot view or retrieve plaintext passwords.
                    </li>
                    <li>
                      <strong>Session JSON Web Tokens (JWT):</strong> Digitally signed, short-lived tokens transmitted via secure HTTP authorization headers to authenticate subsequent API requests.
                    </li>
                    <li>
                      <strong>Step-Up Verification:</strong> High-risk administrative actions (e.g. plan modifications, emergency lock, backup execution, admin reassignment) mandate re-authentication to prevent session hijacking.
                    </li>
                  </ul>
                </div>
              </section>

              {/* 7. How We Use Your Information */}
              <section id="how-we-use-information" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 07</span>
                  <span>•</span>
                  <span>Operational Purposes</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  7. How We Use Your Information
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    We utilize collected information solely for legitimate operational and compliance purposes:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>Provisioning access to multi-tenant accounting dashboards, sales invoicing, purchase logs, and cash/bank modules.</li>
                    <li>Computing automated GST rate divisions (CGST, SGST, IGST) based on seller and buyer state codes.</li>
                    <li>Enforcing Master Subscription limits (firm quotas, user counts, item thresholds).</li>
                    <li>Facilitating automated dispatch of invoices via the Meta WhatsApp Cloud API and email.</li>
                    <li>Maintaining immutable system audit logs to comply with statutory accounting recordkeeping.</li>
                    <li>Detecting security threats, brute-force login anomalies, and preventing unauthorized account takeover.</li>
                  </ul>
                </div>
              </section>

              {/* 8. Data Storage and Security */}
              <section id="data-storage-security" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 08</span>
                  <span>•</span>
                  <span>Infrastructure & Defense</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  8. Data Storage and Security
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    Taxzilla is engineered with deep defense-in-depth infrastructure safeguards:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                      <span className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#753C8D]" />
                        <span>End-to-End Cryptography</span>
                      </span>
                      <p className="text-slate-600">
                        All network traffic is encrypted via TLS 1.3 / HTTPS. All backend database volumes and persistent archives are encrypted at rest with AES-256.
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1">
                      <span className="font-bold text-slate-900 flex items-center gap-1.5">
                        <Database className="w-3.5 h-3.5 text-[#85C041]" />
                        <span>Schema & Tenant Isolation</span>
                      </span>
                      <p className="text-slate-600">
                        Relational data is logically compartmentalized by Super Admin and Firm identifiers. Tenant boundary checks are enforced at every backend service layer.
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* 9. Data Sharing and Third-Party Services */}
              <section id="data-sharing-third-parties" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 09</span>
                  <span>•</span>
                  <span>Third-Party Processors</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  9. Data Sharing and Third-Party Services
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    We share your data only with strictly vetted enterprise sub-processors required to deliver our core services:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Cloud Infrastructure:</strong> Tier-4 certified cloud data centers (AWS / GCP / DigitalOcean) located in India for compliant data residency.
                    </li>
                    <li>
                      <strong>Transactional Communications:</strong> SMS gateways and SMTP providers for delivery of OTPs and password resets.
                    </li>
                    <li>
                      <strong>Statutory Obligations:</strong> We may disclose data if legally mandated by a binding court order, lawful governmental subpoena, or statutory tax inspection authority under Indian law.
                    </li>
                  </ul>
                </div>
              </section>

              {/* 10. WhatsApp Integration and Communication Data */}
              <section id="whatsapp-integration-data" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 10</span>
                  <span>•</span>
                  <span>WhatsApp Messaging Policy</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  10. WhatsApp Integration and Communication Data
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    Taxzilla provides optional direct-to-customer invoice sharing via the <strong>Meta WhatsApp Business Cloud API</strong>:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Trigger Mechanism:</strong> Messages are sent only upon explicit user action (e.g., clicking &quot;Share Invoice via WhatsApp&quot;). Taxzilla does not engage in unsolicited promotional broadcasting.
                    </li>
                    <li>
                      <strong>Data Transmitted:</strong> Customer phone number, invoice summary (number, date, total amount), and a temporary signed PDF download URL.
                    </li>
                    <li>
                      <strong>Retention of Messages:</strong> Taxzilla logs transmission status (sent, delivered, failed) for your firm&apos;s records. We do not store or inspect end-user WhatsApp chats or private media.
                    </li>
                  </ul>
                </div>
              </section>

              {/* 11. Payment Gateway Information */}
              <section id="payment-gateway-information" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 11</span>
                  <span>•</span>
                  <span>Financial Data Safeguards</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  11. Payment Gateway Information
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    When Super Admins purchase or renew master subscription plans:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      All payment processing is handled through <strong>PCI-DSS Level 1 certified payment gateways</strong> (such as Razorpay or Stripe).
                    </li>
                    <li>
                      Taxzilla <strong>never</strong> collects, views, or stores full 16-digit credit/debit card numbers, CVVs, or Net Banking credentials on our application servers.
                    </li>
                    <li>
                      Our systems only retain masked identifiers (e.g. card brand and last 4 digits) alongside the gateway&apos;s unique transaction token for invoice reconciliation and recurring billing.
                    </li>
                  </ul>
                </div>
              </section>

              {/* 12. Cookies and Tracking Technologies */}
              <section id="cookies-tracking-technologies" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 12</span>
                  <span>•</span>
                  <span>Session & Storage</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  12. Cookies and Tracking Technologies
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    Taxzilla utilizes minimal, strictly functional client-side storage technologies:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Authentication Tokens:</strong> Secure local storage and session storage keys used exclusively to maintain your authenticated login state and selected firm context.
                    </li>
                    <li>
                      <strong>UI State:</strong> Cache tokens to preserve sidebar expansion preferences and table sorting options across browser reloads.
                    </li>
                    <li>
                      <strong>No Third-Party Ad Trackers:</strong> We do not deploy third-party advertising cookies, cross-site trackers, or behavioral profiling scripts.
                    </li>
                  </ul>
                </div>
              </section>

              {/* 13. Data Retention */}
              <section id="data-retention" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 13</span>
                  <span>•</span>
                  <span>Record Preservation</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  13. Data Retention
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    As an enterprise billing and taxation engine, Taxzilla complies with Indian statutory recordkeeping mandates:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Statutory Accounting Mandate:</strong> Under the Goods and Services Tax Act and the Companies Act, businesses are required to maintain books of accounts and invoices for a minimum of <strong>six (6) to eight (8) financial years</strong>. We retain your transaction records throughout your active subscription to fulfill this legal requirement.
                    </li>
                    <li>
                      <strong>Post-Cancellation Retention:</strong> Upon subscription termination, your data remains accessible in read-only export format for 30 days. Following 90 days of complete account dormancy, transactional databases may be purged or permanently anonymized in accordance with our disaster recovery schedules.
                    </li>
                  </ul>
                </div>
              </section>

              {/* 14. User Rights and Data Deletion */}
              <section id="user-rights-data-deletion" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 14</span>
                  <span>•</span>
                  <span>User Sovereignty</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  14. User Rights and Data Deletion
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    Under the DPDP Act and applicable data protection norms, you possess specific rights regarding your personal information:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Right to Access & Rectify:</strong> You may view and edit your profile, firm name, addresses, and phone numbers directly from the Organization and Settings consoles.
                    </li>
                    <li>
                      <strong>Right to Data Portability:</strong> Super Admins and Firm Admins can download full accounting data, sales books, and customer directories in JSON or Excel format at any time.
                    </li>
                    <li>
                      <strong>Right to Erasure:</strong> You may request deletion of non-statutory personal data by writing to <a href="mailto:info@taxzilla.in" className="text-[#753C8D] font-bold hover:underline">info@taxzilla.in</a>. (Statutory tax records must be retained pursuant to government tax audit mandates).
                    </li>
                  </ul>
                </div>
              </section>

              {/* 15. Children's Privacy */}
              <section id="childrens-privacy" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 15</span>
                  <span>•</span>
                  <span>Age Restrictions</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  15. Children’s Privacy
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    Taxzilla is an enterprise B2B SaaS accounting and business management application intended exclusively for licensed commercial entities and individuals of legal contracting age (eighteen (18) years of age or older).
                  </p>
                  <p>
                    We do not knowingly collect, solicit, or maintain personal information from individuals under the age of 18. If we discover that a minor has registered an unauthorized account, we will promptly terminate the account and purge associated credentials.
                  </p>
                </div>
              </section>

              {/* 16. Changes to This Privacy Policy */}
              <section id="changes-to-privacy-policy" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 16</span>
                  <span>•</span>
                  <span>Policy Updates</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  16. Changes to This Privacy Policy
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    We may periodically revise this Privacy Policy to reflect evolving privacy regulations, DPDP rules, or new application capabilities.
                  </p>
                  <p>
                    Whenever changes are implemented, we will update the &quot;Last Updated&quot; date at the top of this document. Material modifications will be accompanied by an in-app banner or an email alert to all active Super Admins. Your continued use of the platform after notification constitutes acceptance of the modified policy.
                  </p>
                </div>
              </section>

              {/* 17. Contact Information */}
              <section id="contact-information" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 17</span>
                  <span>•</span>
                  <span>Data Grievance Office</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  17. Contact Information
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    To exercise your data privacy rights, report security vulnerabilities, or contact our designated Grievance Officer:
                  </p>

                  <div className="p-5 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-xs text-slate-700">
                    <div className="font-bold text-slate-900 text-sm">Taxzilla Accounts Solutions</div>
                    <div><strong>Data Protection & Grievance Desk:</strong> <a href="mailto:info@taxzilla.in" className="text-[#753C8D] font-bold hover:underline">info@taxzilla.in</a></div>
                    <div><strong>Compliance Officer:</strong> Legal & Data Governance Division</div>
                    <div><strong>Direct Support Phone:</strong> +91 98765 43210</div>
                    <div><strong>Registered Office:</strong> Tech Innovation Park, Bangalore / Tuticorin, Tamil Nadu, India</div>
                    <div><strong>Response Time:</strong> Written data subject requests are acknowledged within 48 hours and resolved within 30 days.</div>
                  </div>
                </div>
              </section>

              {/* Bottom Navigation Between Legal Docs */}
              <nav aria-label="Document navigation" className="pt-8 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <Link
                  to="/terms-of-service"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-purple-200 bg-purple-50/70 hover:bg-purple-100/70 text-[#753C8D] font-bold text-xs transition"
                >
                  <span>Read Terms of Service</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>

                <button
                  type="button"
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  className="text-xs text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
                >
                  Back to Top ↑
                </button>
              </nav>

            </div>
          </div>
        </div>
      </main>

      <LegalFooter />
    </div>
  );
}
