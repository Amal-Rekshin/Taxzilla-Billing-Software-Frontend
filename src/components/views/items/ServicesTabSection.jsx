import { Edit2, Trash2 } from 'lucide-react';

export default function ServicesTabSection({
  services,
  setServiceForm,
  setModalType,
  setEditingItem,
  handleDeleteService
}) {
  return (
    <div className="space-y-4">
      {services.length === 0 ? (
        <div className="h-full min-h-[480px] flex flex-col items-center justify-center bg-white rounded-md border border-slate-200 p-8 shadow-2xs text-center">
          <div className="w-56 h-36 bg-[#f4f8fc] rounded-2xl flex items-center justify-center p-4 border border-slate-100 mb-6">
            <svg className="w-32 h-32" viewBox="0 0 200 200" fill="none">
              <path d="M100 20C144.183 20 180 55.8172 180 100C180 144.183 144.183 180 100 180C55.8172 180 20 144.183 20 100C20 55.8172 55.8172 20 100 20Z" fill="#EBF5FF" />
              <rect x="65" y="55" width="70" height="85" rx="6" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2.5" />
              <circle cx="135" cy="135" r="20" fill="#F59E0B" />
            </svg>
          </div>
          <p className="text-slate-600 text-xs sm:text-sm font-medium mb-5">
            Add services you provide to your customers and create Sale invoices for them faster.
          </p>
          <button
            onClick={() => {
              if (setEditingItem) setEditingItem(null);
              setServiceForm({ name: '', code: `SRV-00${services.length + 1}`, price: '', sac: '' });
              setModalType('ADD_SERVICE');
            }}
            className="bg-[#f59e0b] hover:bg-[#e08e00] text-white font-bold text-xs px-6 py-2.5 rounded-md shadow-md transition cursor-pointer"
          >
            Add Your First Service
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-sm border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50/50">
            <h3 className="font-bold text-xs text-slate-700 uppercase">Registered Services ({services.length})</h3>
            <button
              onClick={() => {
                if (setEditingItem) setEditingItem(null);
                setServiceForm({ name: '', code: `SRV-00${services.length + 1}`, price: '', sac: '' });
                setModalType('ADD_SERVICE');
              }}
              className="bg-[#f59e0b] hover:bg-[#e08e00] text-white font-bold text-xs px-3 py-1.5 rounded cursor-pointer transition"
            >
              + Add Service
            </button>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-bold border-b">
              <tr>
                <th className="py-3 px-4">Service Name</th>
                <th className="py-3 px-4">Service Code</th>
                <th className="py-3 px-4">SAC Code</th>
                <th className="py-3 px-4 text-right">Service Charge</th>
                <th className="py-3 px-4 text-center w-24">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {services.map(srv => (
                <tr key={srv.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-bold text-slate-800">{srv.name}</td>
                  <td className="py-3 px-4 text-slate-500 font-mono">{srv.code}</td>
                  <td className="py-3 px-4 text-slate-500">{srv.sac}</td>
                  <td className="py-3 px-4 text-right font-bold text-slate-900">{srv.price}</td>
                  <td className="py-3 px-4 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (setEditingItem) setEditingItem(srv);
                          setServiceForm({
                            name: srv.name || '',
                            code: srv.code || '',
                            price: srv.price ? String(srv.price).replace(/[^0-9.]/g, '') : '',
                            sac: srv.sac || ''
                          });
                          setModalType('ADD_SERVICE');
                        }}
                        className="text-slate-500 hover:text-[#753c8d] p-1 rounded transition cursor-pointer"
                        title="Edit Service"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {handleDeleteService && (
                        <button
                          type="button"
                          onClick={() => handleDeleteService(srv.id)}
                          className="text-slate-400 hover:text-rose-600 p-1 rounded transition cursor-pointer"
                          title="Delete Service"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
