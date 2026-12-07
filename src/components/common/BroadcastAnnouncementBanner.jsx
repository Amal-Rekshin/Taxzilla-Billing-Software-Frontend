import { AlertTriangle, Info, Megaphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

export default function BroadcastAnnouncementBanner() {
  const { isAuthenticated } = useAuth();
  const [banners, setBanners] = useState([]);

  useEffect(() => {
    if (isAuthenticated) {
      loadActiveBanners();
    } else {
      setBanners([]);
    }
  }, [isAuthenticated]);

  const loadActiveBanners = async () => {
    try {
      const active = await api.announcements.getActive();
      setBanners(active || []);
    } catch {
      // non-critical
    }
  };

  const handleDismiss = async (id) => {
    // Optimistically remove
    setBanners((prev) => prev.filter((b) => b.id !== id));
    try {
      await api.announcements.dismiss(id);
    } catch {
      // ignore
    }
  };

  if (!banners || banners.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1 w-full z-30">
      {banners.map((banner) => {
        const isMaintenance = banner.type === 'MAINTENANCE';
        const isUpdate = banner.type === 'PRODUCT_UPDATE';

        return (
          <div
            key={banner.id}
            className={`px-4 py-2.5 flex items-center justify-between text-xs transition-all shadow-sm ${
              isMaintenance
                ? 'bg-amber-500 text-amber-950 border-b border-amber-600/30'
                : isUpdate
                ? 'bg-blue-600 text-white border-b border-blue-700'
                : 'bg-purple-700 text-white border-b border-purple-800'
            }`}
          >
            <div className="flex items-center gap-2.5 flex-1 min-w-0 pr-4">
              {isMaintenance ? (
                <AlertTriangle className="w-4 h-4 text-amber-950 flex-shrink-0 animate-bounce" />
              ) : isUpdate ? (
                <Info className="w-4 h-4 text-white flex-shrink-0" />
              ) : (
                <Megaphone className="w-4 h-4 text-purple-200 flex-shrink-0" />
              )}
              <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2 truncate">
                <span className="font-bold tracking-wide uppercase text-[11px] truncate">{banner.title}</span>
                <span className="hidden sm:inline opacity-60">•</span>
                <span className="truncate opacity-95">{banner.body}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleDismiss(banner.id)}
              className="p-1 rounded hover:bg-black/10 transition flex-shrink-0"
              title="Dismiss announcement"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
