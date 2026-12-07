import { FileSearch } from 'lucide-react';
import AuditTrailTable from '../../audit/AuditTrailTable';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function OwnerAuditTrailView() {
  return (
    <div className="space-y-6">
      <PageSectionHeader
        icon={FileSearch}
        title="Global Audit Trail (Including Developer)"
        description="Immutable platform audit log across all 5 levels (Developer, Owner, Super Admin, Admin, User). Filter by role hierarchy level and export full audit records as CSV."
      />

      <AuditTrailTable />
    </div>
  );
}
