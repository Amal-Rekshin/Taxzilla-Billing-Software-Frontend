import { AlertTriangle, FileText, History, ShieldAlert } from 'lucide-react';
import React, { useState } from 'react';
import AuditTrailTable from '../../audit/AuditTrailTable';
import LoginHistoryTable from '../../audit/LoginHistoryTable';
import SecurityEventsTable from '../../audit/SecurityEventsTable';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function GlobalAuditLogsView() {
  const [activeTab, setActiveTab] = useState('audit'); // 'audit' | 'logins' | 'failed' | 'events'

  const tabs = [
    { id: 'audit', label: 'Audit Trail', icon: FileText },
    { id: 'logins', label: 'Login History', icon: History },
    { id: 'failed', label: 'Failed Logins', icon: AlertTriangle },
    { id: 'events', label: 'Security Events', icon: ShieldAlert },
  ];

  return (
    <div className="flex-1 flex flex-col gap-4 min-h-0">
      <PageSectionHeader
        icon={FileText}
        title="Audit Trail & Security Monitoring"
        description="Immutable append-only audit trail, login history, and security events scoped by role hierarchy."
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        tabsLabel="Audit and security views"
        tabPanelId="audit-security-panel"
      />
      <div id="audit-security-panel" role="tabpanel" aria-labelledby={`tab-${activeTab}`} className="flex-1 flex flex-col min-h-0">
      {activeTab === 'audit' && <AuditTrailTable />}
      {activeTab === 'logins' && <LoginHistoryTable failedOnly={false} />}
      {activeTab === 'failed' && <LoginHistoryTable failedOnly />}
      {activeTab === 'events' && <SecurityEventsTable />}
      </div>
    </div>
  );
}
