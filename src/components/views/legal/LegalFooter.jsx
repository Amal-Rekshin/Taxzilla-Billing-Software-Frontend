import { CheckCircle2, FileText, Lock, Mail, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import brandLogo from '../../../assets/login_brand_logo.png';

export default function LegalFooter() {
  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-12">
          {/* Col 1: Brand & Overview */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <img
                src={brandLogo}
                alt="Taxzilla"
                className="h-8 w-auto brightness-0 invert object-contain"
              />
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Intelligent GST billing, multi-tenant accounting, and master subscription management software engineered for growing Indian enterprises and firms.
            </p>
            <div className="flex items-center gap-2 text-[11px] text-emerald-400 font-semibold bg-emerald-950/60 border border-emerald-800/80 rounded-lg px-2.5 py-1.5 w-fit">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>DPDP & GST Statutory Aligned</span>
            </div>
          </div>

          {/* Col 2: Legal Documents */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Legal Documents
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link
                  to="/terms-of-service"
                  className="hover:text-purple-300 transition-colors inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3 h-3 text-[#85C041]" />
                  <span>Terms of Service</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/privacy-policy"
                  className="hover:text-purple-300 transition-colors inline-flex items-center gap-1.5"
                >
                  <Lock className="w-3 h-3 text-[#85C041]" />
                  <span>Privacy Policy</span>
                </Link>
              </li>
              <li>
                <Link
                  to="/terms-of-service#acceptable-use"
                  className="hover:text-purple-300 transition-colors text-slate-400 hover:text-slate-200"
                >
                  Acceptable Use Policy
                </Link>
              </li>
              <li>
                <Link
                  to="/terms-of-service#subscription-plans"
                  className="hover:text-purple-300 transition-colors text-slate-400 hover:text-slate-200"
                >
                  Master Subscription Terms
                </Link>
              </li>
              <li>
                <Link
                  to="/privacy-policy#whatsapp-integration"
                  className="hover:text-purple-300 transition-colors text-slate-400 hover:text-slate-200"
                >
                  WhatsApp Communication Policy
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 3: Architecture & Security */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Security & Compliance
            </h3>
            <ul className="space-y-2 text-xs text-slate-400">
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#85C041]"></span>
                <span>Multi-Tenant Schema Isolation</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#85C041]"></span>
                <span>Strict 37-Permission RBAC Matrix</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#85C041]"></span>
                <span>TLS 1.3 & AES-256 Storage</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#85C041]"></span>
                <span>Automated Daily Database Backups</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#85C041]"></span>
                <span>PCI-DSS Tokenized Payments</span>
              </li>
            </ul>
          </div>

          {/* Col 4: Contact & Grievance */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Compliance & Grievance Desk
            </h3>
            <ul className="space-y-2.5 text-xs text-slate-300">
              <li className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[#85C041] shrink-0" />
                <a href="mailto:info@taxzilla.in" className="hover:text-white transition">
                  info@taxzilla.in
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-[#85C041] shrink-0" />
                <span>+91 98765 43210</span>
              </li>
              <li className="flex items-start gap-2 text-slate-400">
                <MapPin className="w-3.5 h-3.5 text-[#85C041] shrink-0 mt-0.5" />
                <span>Taxzilla Technologies Pvt Ltd, Bangalore / Tuticorin, India</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-12 pt-8 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>
            © {new Date().getFullYear()} Taxzilla Accounts Solutions. All rights reserved.
          </p>
          <div className="flex items-center gap-6">
            <Link to="/terms-of-service" className="hover:text-slate-300 transition">
              Terms of Service
            </Link>
            <span>•</span>
            <Link to="/privacy-policy" className="hover:text-slate-300 transition">
              Privacy Policy
            </Link>
            <span>•</span>
            <span className="text-slate-600">Draft v1.4 (Official Review)</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
