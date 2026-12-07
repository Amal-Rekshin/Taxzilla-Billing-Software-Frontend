import { AlertTriangle, Mail, RefreshCw, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import logo from '../../assets/Taxzilla_logo.jpg';
import api from '../../services/api';

export default function MaintenancePageView() {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  const checkStatus = async () => {
    setLoading(true);
    try {
      const res = await api.public.getPlatformStatus();
      setStatus(res);
      if (res && !res.maintenanceMode) {
        window.location.href = '/login';
      }
    } catch {
      // keep on maintenance screen
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkStatus();
  }, []);

  return (
    <div className="min-h-screen bg-slate-100 text-white flex flex-col items-center justify-center p-6 select-none">
      <div className="max-w-md w-full bg-white border border-gray-300 rounded-3xl p-8 backdrop-blur-xl shadow-2xl text-center space-y-6">
        <div className="flex justify-center">
          <img src={logo} alt="Taxzilla" className="h-12 w-auto rounded-xl" />
        </div>

        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto shadow-inner">
          <AlertTriangle className="w-8 h-8 animate-pulse" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-bold tracking-tight text-white">Under Scheduled Maintenance</h1>
          <p className="text-sm text-gray-500 leading-relaxed">
            {status?.message ||
              'Taxzilla Billing is currently undergoing scheduled platform upgrades and maintenance. Please check back shortly.'}
          </p>
        </div>

        <div className="p-4 bg-gray-50 border border-slate-300 rounded-2xl flex items-center justify-center gap-2 text-xs text-gray-700">
          <Mail className="w-4 h-4 text-purple-400" />
          <span>Need urgent support? Reach out to</span>
          <a
            href={`mailto:${status?.supportEmail || 'info@taxzilla.in'}`}
            className="text-purple-500 font-bold hover:underline"
          >
            {status?.supportEmail || 'info@taxzilla.in'}
          </a>
        </div>

        <div>
          <button
            type="button"
            onClick={checkStatus}
            disabled={loading}
            className="w-full py-3 bg-theme-purple hover:bg-theme-purple-dark text-white rounded-xl text-sm font-bold shadow-lg transition flex items-center justify-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Check Platform Status</span>
          </button>
        </div>
      </div>

      <div className="mt-8 text-xs text-slate-500 flex items-center gap-2">
        <ShieldAlert className="w-4 h-4" />
        <span>Taxzilla Platform Operations</span>
      </div>
    </div>
  );
}

