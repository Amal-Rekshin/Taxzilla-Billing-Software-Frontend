import {
  Building2,
  ChevronRight,
  Clock,
  FileText,
  HelpCircle,
  Mail,
  Scale,
  ShieldAlert
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import LegalFooter from './LegalFooter';
import LegalHeader from './LegalHeader';

export default function TermsOfServiceView() {
  const [activeSection, setActiveSection] = useState('introduction');

  useEffect(() => {
    // Set SEO Document Title & Meta Description
    document.title = 'Terms of Service | Taxzilla – Multi-Tenant Accounting Platform';
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.name = 'description';
      document.head.appendChild(metaDesc);
    }
    metaDesc.content =
      'Taxzilla Terms of Service: Master subscription inheritance, GST billing compliance, multi-tenant accounting governance, and acceptable use policies.';

    // Scroll to top upon initial mount or if hash present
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

    // IntersectionObserver to highlight active TOC item smoothly
    const sectionIds = [
      'introduction',
      'about-taxzilla',
      'account-registration',
      'user-roles-permissions',
      'subscription-plans-billing',
      'payments-refunds-cancellations',
      'acceptable-use-policy',
      'invoice-business-data',
      'data-storage-security',
      'third-party-integrations',
      'service-availability-modifications',
      'account-suspension-termination',
      'limitation-of-liability',
      'changes-to-terms',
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
        // Fallback gracefully if observer constructor fails
      }
    }

    return () => {
      if (observer) {
        observer.disconnect();
      }
    };
  }, []);

  const tocItems = [
    { id: 'introduction', title: '1. Introduction and Acceptance of Terms' },
    { id: 'about-taxzilla', title: '2. About Taxzilla' },
    { id: 'account-registration', title: '3. Account Registration and Responsibilities' },
    { id: 'user-roles-permissions', title: '4. User Roles and Permissions' },
    { id: 'subscription-plans-billing', title: '5. Subscription Plans and Billing' },
    { id: 'payments-refunds-cancellations', title: '6. Payments, Refunds and Cancellations' },
    { id: 'acceptable-use-policy', title: '7. Acceptable Use Policy' },
    { id: 'invoice-business-data', title: '8. Invoice and Business Data Responsibilities' },
    { id: 'data-storage-security', title: '9. Data Storage and Security' },
    { id: 'third-party-integrations', title: '10. Third-Party Services and Integrations' },
    { id: 'service-availability-modifications', title: '11. Service Availability and Modifications' },
    { id: 'account-suspension-termination', title: '12. Account Suspension and Termination' },
    { id: 'limitation-of-liability', title: '13. Limitation of Liability' },
    { id: 'changes-to-terms', title: '14. Changes to Terms' },
    { id: 'contact-information', title: '15. Contact Information' },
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
      <LegalHeader activeDoc="terms" />

      <main className="flex-1 flex flex-col">
        {/* Hero Header */}
        <header className="bg-linear-to-b from-white via-purple-50/30 to-slate-50 border-b border-slate-200/80 pt-10 pb-12 sm:pt-14 sm:pb-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-4xl">
              {/* Top Tag & Status */}
              <div className="flex flex-wrap items-center gap-2 mb-4 text-xs font-medium">
                <span className="px-2.5 py-1 rounded-md text-[11px] font-extrabold uppercase tracking-wider bg-[#753C8D] text-white">
                  Legal Contract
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
                Terms of Service
              </h1>

              <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed font-normal">
                Please review these Terms of Service carefully before subscribing to, accessing, or utilizing the Taxzilla platform. This agreement establishes the governing terms for multi-tenant accounts, Master Subscription inheritance, GST invoice generation, and commercial usage rights.
              </p>

              {/* Document Meta Row */}
              <div className="mt-6 pt-6 border-t border-slate-200/70 flex flex-wrap items-center gap-6 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#753C8D]" />
                  <span>Reading Time: ~12 minutes</span>
                </div>
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#85C041]" />
                  <span>Applicable to: Super Admins, Firm Admins & Enterprise Tenants</span>
                </div>
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4 text-slate-500" />
                  <span>Jurisdiction: Bangalore / Tamil Nadu, India</span>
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
                      <FileText className="w-4 h-4 text-[#753C8D]" />
                      <span>Table of Contents</span>
                    </h2>
                    <span className="text-[10px] font-bold text-slate-400">15 Sections</span>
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

                {/* Quick Legal Help Box */}
                <div className="bg-linear-to-br from-slate-900 to-slate-800 rounded-2xl p-5 text-white shadow-xs space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-purple-300">
                    <HelpCircle className="w-4 h-4 text-[#85C041]" />
                    <span>Legal & Compliance Support</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Questions regarding commercial terms, enterprise master subscriptions, or SLA agreements?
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
                      <FileText className="w-4 h-4 text-[#753C8D]" />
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

              {/* 1. Introduction and Acceptance of Terms */}
              <section id="introduction" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 01</span>
                  <span>•</span>
                  <span>General Framework</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  1. Introduction and Acceptance of Terms
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    Welcome to <strong>Taxzilla</strong> (&quot;Platform&quot;, &quot;we&quot;, &quot;us&quot;, or &quot;our&quot;), an intelligent multi-tenant SaaS billing, accounting, inventory, and Goods and Services Tax (GST) compliance platform developed and operated by Taxzilla Accounts Solutions.
                  </p>
                  <p>
                    By accessing, creating an account on, subscribing to, or using the Taxzilla web platform or APIs, you (&quot;Subscriber&quot;, &quot;Super Admin&quot;, &quot;Firm Admin&quot;, &quot;User&quot;, or &quot;Customer&quot;) enter into a legally binding agreement governed by these Terms of Service (&quot;Terms&quot;) and our <Link to="/privacy-policy" className="text-[#753C8D] font-semibold hover:underline">Privacy Policy</Link>.
                  </p>
                  <div className="p-4 rounded-xl bg-purple-50/60 border border-purple-100 text-purple-900 text-xs leading-relaxed">
                    <strong>Binding Acknowledgment:</strong> If you are registering an account on behalf of an incorporated entity, partnership, or proprietorship firm, you represent and warrant that you hold legal authority to bind that entity to these Terms. If you do not agree to all provisions, you must immediately cease accessing the platform.
                  </div>
                </div>
              </section>

              {/* 2. About Taxzilla */}
              <section id="about-taxzilla" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 02</span>
                  <span>•</span>
                  <span>Service Scope</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  2. About Taxzilla
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    Taxzilla delivers an enterprise-grade cloud accounting infrastructure engineered to solve the complexities of modern multi-business operations. Key architectural capabilities include:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Multi-Firm Hierarchy:</strong> Centralized Super Admin accounts capable of organizing and administrating multiple independent client or company firms.
                    </li>
                    <li>
                      <strong>GST Invoicing & Billing:</strong> Creation and dispatch of GST-compliant sales invoices, tax vouchers, debit/credit notes, and purchase ledgers adhering to Central and State GST regulations.
                    </li>
                    <li>
                      <strong>Inventory & Catalog Control:</strong> Real-time item pricing, stock tracking, batch numbers, HSN/SAC code mapping, and warehouse management.
                    </li>
                    <li>
                      <strong>Master Subscription Architecture:</strong> A centralized quota framework where the Super Admin purchases a master plan that automatically governs all subsidiary firms, admins, and operational staff.
                    </li>
                    <li>
                      <strong>Communication Integrations:</strong> Automated dispatch of invoices and receipts through the Meta WhatsApp Business Cloud API and secure email channels.
                    </li>
                  </ul>
                </div>
              </section>

              {/* 3. Account Registration and Responsibilities */}
              <section id="account-registration" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 03</span>
                  <span>•</span>
                  <span>Account Governance</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  3. Account Registration and Responsibilities
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    To use the platform, users must be registered through verified administrative invitation or direct platform onboarding. You agree to:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      Provide true, accurate, current, and complete legal entity and contact details during account onboarding.
                    </li>
                    <li>
                      Maintain the strict confidentiality of your authentication credentials, multi-factor keys, and API tokens. Account credentials may not be shared, pooled, or assigned to multiple individuals.
                    </li>
                    <li>
                      Accept exclusive responsibility for all activities, transactions, records created, and modifications performed under your user account.
                    </li>
                    <li>
                      Immediately notify Taxzilla at <a href="mailto:info@taxzilla.in" className="text-[#753C8D] font-bold hover:underline">info@taxzilla.in</a> upon identifying any unauthorized access or breach of security.
                    </li>
                  </ul>
                </div>
              </section>

              {/* 4. User Roles and Permissions */}
              <section id="user-roles-permissions" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 04</span>
                  <span>•</span>
                  <span>RBAC & Privilege Ceilings</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  4. User Roles and Permissions
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    Taxzilla enforces a strict, multi-tiered Role-Based Access Control (RBAC) architecture backed by 37 validated platform permission codes and strict role ceilings:
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <span className="text-xs font-bold text-slate-900 block mb-1">Developer Role</span>
                      <p className="text-xs text-slate-600">
                        Top-tier technical root authority. Operates disaster recovery, schema migrations, killswitch controls, emergency maintenance, and creates Platform Owners. Zero access to business transactional data.
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <span className="text-xs font-bold text-slate-900 block mb-1">Platform Owner</span>
                      <p className="text-xs text-slate-600">
                        Commercial authority. Configures global subscription plans, pricing, discount coupons, tenant quotas, and super admin account governance.
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <span className="text-xs font-bold text-slate-900 block mb-1">Super Admin</span>
                      <p className="text-xs text-slate-600">
                        Organization master subscriber. Purchases commercial plans, spawns and administrates client firms, and creates Firm Admins and team accounts.
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <span className="text-xs font-bold text-slate-900 block mb-1">Firm Admin & Staff</span>
                      <p className="text-xs text-slate-600">
                        Operational accounting tier. Generates sales invoices, records purchases, logs bank entries, and downloads tax audit reports within their assigned firm scope.
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 pt-1">
                    Users agree never to attempt privilege escalation, unauthorized API calls, or circumvention of RBAC role ceilings.
                  </p>
                </div>
              </section>

              {/* 5. Subscription Plans and Billing */}
              <section id="subscription-plans-billing" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 05</span>
                  <span>•</span>
                  <span>Commercial Terms</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  5. Subscription Plans and Billing
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    Taxzilla operates under a <strong>Master Subscription Inheritance Model</strong>:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Single Master Contract:</strong> Subscriptions are purchased exclusively by the Super Admin account. All child firms, branch offices, firm administrators, and operational users inherit access and quotas from this master plan.
                    </li>
                    <li>
                      <strong>Enforced Quotas:</strong> Subscription tiers determine firm creation limits, maximum active user seats, monthly invoice volume, and advanced feature access (e.g. automated bank feeds, developer webhooks).
                    </li>
                    <li>
                      <strong>Centralized Validation:</strong> Plan validation is evaluated in real time by the backend service. Plan limits cannot be overridden, bypassed, or forged by frontend client manipulations.
                    </li>
                    <li>
                      <strong>Automatic Expiry & Grace Periods:</strong> If a Super Admin subscription expires or enters a delinquent state, write operations (e.g. creating new invoices or adding firms) may be temporarily suspended while preserving read-only access to historical accounting records.
                    </li>
                  </ul>
                </div>
              </section>

              {/* 6. Payments, Refunds and Cancellations */}
              <section id="payments-refunds-cancellations" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 06</span>
                  <span>•</span>
                  <span>Financial Transactions</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  6. Payments, Refunds and Cancellations
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    All subscription fees are billed in Indian Rupees (INR) and are subject to applicable Goods and Services Tax (GST at 18%).
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Payment Processing:</strong> Transactions are handled securely via PCI-DSS compliant payment gateways (Razorpay / Stripe). Taxzilla does not store raw credit card numbers or banking passwords.
                    </li>
                    <li>
                      <strong>Recurring Billing:</strong> Unless explicitly cancelled prior to the renewal date, subscriptions automatically renew at the current tier rate.
                    </li>
                    <li>
                      <strong>Refund Policy:</strong> Subscription fees are generally non-refundable once the billing cycle begins. Refund requests prompted by technical service failures or double-billing will be reviewed on a case-by-case basis within 7 business days of written notice.
                    </li>
                    <li>
                      <strong>Cancellation:</strong> Super Admins may cancel their subscription at any time via the billing console. Cancellation takes effect at the conclusion of the active prepaid billing cycle.
                    </li>
                  </ul>
                </div>
              </section>

              {/* 7. Acceptable Use Policy */}
              <section id="acceptable-use-policy" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 07</span>
                  <span>•</span>
                  <span>User Conduct</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  7. Acceptable Use Policy
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    You agree to use Taxzilla exclusively for lawful business accounting and commercial billing purposes. You expressly agree NOT to:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg border border-red-100 bg-red-50/40 text-red-950 flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>Attempt unauthorized penetration testing, vulnerability scanning, or denial-of-service against Taxzilla clusters.</span>
                    </div>
                    <div className="p-3 rounded-lg border border-red-100 bg-red-50/40 text-red-950 flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>Decompile, reverse engineer, or extract proprietary database schema or algorithmic calculation routines.</span>
                    </div>
                    <div className="p-3 rounded-lg border border-red-100 bg-red-50/40 text-red-950 flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>Generate fraudulent, counterfeit, or illicit tax invoices to evade GST or statutory financial levies.</span>
                    </div>
                    <div className="p-3 rounded-lg border border-red-100 bg-red-50/40 text-red-950 flex items-start gap-2">
                      <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span>Use the WhatsApp Cloud API integration to broadcast spam, abusive solicitations, or deceptive marketing materials.</span>
                    </div>
                  </div>
                </div>
              </section>

              {/* 8. Invoice and Business Data Responsibilities */}
              <section id="invoice-business-data" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 08</span>
                  <span>•</span>
                  <span>Tax Compliance & Ownership</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  8. Invoice and Business Data Responsibilities
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    <strong>Data Ownership:</strong> You retain full, exclusive ownership of all customer records, item inventories, supplier ledgers, and transaction invoices recorded within your tenant database.
                  </p>
                  <p>
                    <strong>Tax Liability Disclaimer:</strong> Taxzilla provides automated calculation tools, HSN/SAC lookups, and standardized GST templates. However:
                  </p>
                  <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-950 text-xs space-y-2">
                    <p>
                      <strong>Important Regulatory Notice:</strong> Taxzilla is a software application and does not provide chartered accountancy, legal tax consulting, or auditing services.
                    </p>
                    <p>
                      The Subscriber bears sole responsibility for verifying the legal accuracy of GSTIN numbers, state codes, tax slabs (0%, 5%, 12%, 18%, 28%), reverse charge applicability, and e-Invoice/e-Way bill filings before submitting data to tax authorities.
                    </p>
                  </div>
                </div>
              </section>

              {/* 9. Data Storage and Security */}
              <section id="data-storage-security" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 09</span>
                  <span>•</span>
                  <span>Data Safeguards</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  9. Data Storage and Security
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    Taxzilla maintains rigorous technical, administrative, and physical security standards designed to safeguard financial assets:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Encryption:</strong> All data transmitted to and from Taxzilla is protected via Transport Layer Security (TLS 1.3). Database snapshots and persistent storage volumes utilize AES-256 bit encryption at rest.
                    </li>
                    <li>
                      <strong>Multi-Tenant Isolation:</strong> Logical and schema-level boundaries prevent cross-tenant data leakage between independent Super Admin accounts and their respective firms.
                    </li>
                    <li>
                      <strong>Automated Backups:</strong> Automated daily database snapshots are generated, archived to redundant storage, and regularly tested through automated restore verification scripts.
                    </li>
                    <li>
                      <strong>Immutable Audit Trails:</strong> Sensitive operations (permission changes, user suspensions, password resets, export jobs) are permanently logged with operator timestamps and IP addresses.
                    </li>
                  </ul>
                </div>
              </section>

              {/* 10. Third-Party Services and Integrations */}
              <section id="third-party-integrations" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 10</span>
                  <span>•</span>
                  <span>External APIs</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  10. Third-Party Services and Integrations
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    The platform integrates with third-party service providers to deliver enhanced functionality:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Meta WhatsApp Business Cloud API:</strong> Facilitates dispatch of digital invoices and delivery notifications directly to customer mobile numbers. Your use is subject to Meta&apos;s WhatsApp Business Terms of Service.
                    </li>
                    <li>
                      <strong>Payment Gateways:</strong> Integration with Razorpay, Stripe, or authorized UPI providers for subscription collection and payment links.
                    </li>
                    <li>
                      <strong>Email and SMS Gateways:</strong> Integration with transactional messaging providers for password resets, activation links, and daily billing summaries.
                    </li>
                  </ul>
                  <p className="text-xs text-slate-500">
                    Taxzilla is not liable for temporary downtimes, throttling, or policy modifications imposed by external API vendors beyond our reasonable control.
                  </p>
                </div>
              </section>

              {/* 11. Service Availability and Modifications */}
              <section id="service-availability-modifications" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 11</span>
                  <span>•</span>
                  <span>Uptime & Releases</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  11. Service Availability and Modifications
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    We strive to provide continuous platform availability with a <strong>99.9% uptime target</strong>, excluding scheduled maintenance windows.
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Maintenance Windows:</strong> Routine patches and schema migrations are scheduled during off-peak hours with advance platform notification banners.
                    </li>
                    <li>
                      <strong>Product Evolution:</strong> Taxzilla continuously updates its feature suite, UI components, and API specs to comply with evolving tax legislation and performance benchmarks.
                    </li>
                  </ul>
                </div>
              </section>

              {/* 12. Account Suspension and Termination */}
              <section id="account-suspension-termination" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 12</span>
                  <span>•</span>
                  <span>Enforcement & Closure</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  12. Account Suspension and Termination
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    Taxzilla reserves the right to suspend or terminate accounts under specific governance circumstances:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      <strong>Breach of Policy:</strong> Any material breach of the Acceptable Use Policy, reverse engineering, or intentional fraudulent billing.
                    </li>
                    <li>
                      <strong>Payment Default:</strong> Continued non-payment of subscription fees following reasonable written grace period notices.
                    </li>
                    <li>
                      <strong>Emergency Killswitch:</strong> Immediate isolation initiated by Platform Developers in the event of an active cyber incident or threat to platform integrity.
                    </li>
                    <li>
                      <strong>Data Export Period:</strong> Upon voluntary termination, users are afforded a 30-day export window to download sales, item, and accounting records in standard JSON or Excel format.
                    </li>
                  </ul>
                </div>
              </section>

              {/* 13. Limitation of Liability */}
              <section id="limitation-of-liability" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 13</span>
                  <span>•</span>
                  <span>Legal Disclaimers</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  13. Limitation of Liability
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    To the maximum extent permitted by applicable Indian law, Taxzilla Technologies Pvt Ltd, its directors, employees, and software architects shall not be liable for:
                  </p>
                  <ul className="list-disc pl-5 space-y-2">
                    <li>
                      Any indirect, incidental, punitive, special, or consequential damages, including loss of business profits, revenue, goodwill, or operational data.
                    </li>
                    <li>
                      Penalties, tax assessments, or late fees levied by GST authorities arising from erroneous manual data entry, improper tax rate selection, or overdue filings by the Subscriber.
                    </li>
                    <li>
                      Service disruptions resulting from internet service providers, force majeure events, or national utility outages.
                    </li>
                  </ul>
                  <p className="font-semibold text-slate-800">
                    In all circumstances, Taxzilla&apos;s aggregate liability shall be strictly limited to the actual amount paid by the Subscriber in the three (3) months preceding the claim.
                  </p>
                </div>
              </section>

              {/* 14. Changes to Terms */}
              <section id="changes-to-terms" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 14</span>
                  <span>•</span>
                  <span>Amendments</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  14. Changes to Terms
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    We reserve the right to revise these Terms to reflect operational advancements, statutory amendments, or new platform features.
                  </p>
                  <p>
                    When material amendments occur, we will notify Subscribers via platform announcements, email notifications, or prominent banners on the login portal at least thirty (30) days prior to the effective date. Your continued access to the platform following notice signifies binding acceptance of the revised Terms.
                  </p>
                </div>
              </section>

              {/* 15. Contact Information */}
              <section id="contact-information" className="scroll-mt-24 space-y-4 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-wider text-[#753C8D]">
                  <span>Section 15</span>
                  <span>•</span>
                  <span>Communications Desk</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                  15. Contact Information
                </h2>
                <div className="text-sm text-slate-600 space-y-3 leading-relaxed">
                  <p>
                    For inquiries, formal notices, or legal questions concerning these Terms of Service, please contact our compliance and corporate governance desk:
                  </p>

                  <div className="p-5 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-xs text-slate-700">
                    <div className="font-bold text-slate-900 text-sm">Taxzilla Accounts Solutions</div>
                    <div><strong>Legal & Compliance Desk:</strong> <a href="mailto:info@taxzilla.in" className="text-[#753C8D] font-bold hover:underline">info@taxzilla.in</a></div>
                    <div><strong>Registered Helpline:</strong> +91 98765 43210</div>
                    <div><strong>Operating Headquarters:</strong> Corporate Tech Hub, Bangalore / Tuticorin, Tamil Nadu, India</div>
                    <div><strong>Hours of Operation:</strong> Monday through Saturday, 9:00 AM – 6:30 PM IST</div>
                  </div>
                </div>
              </section>

              {/* Bottom Navigation Between Legal Docs */}
              <nav aria-label="Document navigation" className="pt-8 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <Link
                  to="/privacy-policy"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-purple-200 bg-purple-50/70 hover:bg-purple-100/70 text-[#753C8D] font-bold text-xs transition"
                >
                  <span>Read Privacy Policy</span>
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
