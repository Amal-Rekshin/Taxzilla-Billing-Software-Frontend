import { FirmManagementPanel } from '../../common/FirmManagement';

/**
 * Admin Console ▸ Firms. Same self-service Firm Management as every user gets: no firm quota and
 * no approval queue. The Admin sees and manages every firm of their organization.
 */
export default function FirmsTab({ onRefreshFirms }) {
  return (
    <div className="space-y-3">
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <h2 className="font-bold text-sm sm:text-base text-slate-800">Organization Firms</h2>
        <p className="text-xs text-slate-500 mt-1">
          Firms created by you and your users. There is no limit on the number of firms, and users create their own firms without approval.
        </p>
      </div>
      <FirmManagementPanel onChanged={onRefreshFirms} />
    </div>
  );
}
