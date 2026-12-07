import { FileBarChart, Link2, Network, Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import PageSectionHeader from '../../common/PageSectionHeader';
import CreateShareLink from './accountantAccess/CreateShareLink';
import ShareLinkDetail from './accountantAccess/ShareLinkDetail';
import ShareLinksList from './accountantAccess/ShareLinksList';
import { primaryButton } from './accountantAccess/shareUi';

/**
 * Accountant & CA Access: share read-only reports with an external CA or accountant through a secure link.
 *
 * Views (?view=…): "mine" (My Shared Links), "hierarchy" (links of the Admin's Users / the Super Admin's whole
 * hierarchy), "create" and "link" (&id=…, details). Every scope rule is enforced by the backend
 * (/api/accountant-access); the tabs only decide what to ask for.
 */
export default function AccountantAccessView() {
  const auth = useAuth();
  const accountType = String(auth?.user?.accountType || '').toUpperCase();
  const canMonitor = accountType === 'ADMIN' || accountType === 'SUPER_ADMIN';
  const [params, setParams] = useSearchParams();
  const [refreshKey, setRefreshKey] = useState(0);

  const view = ['mine', 'hierarchy', 'create', 'link'].includes(params.get('view')) ? params.get('view') : 'mine';
  const activeView = view === 'hierarchy' && !canMonitor ? 'mine' : view;
  const linkId = params.get('id');
  const from = params.get('from') === 'hierarchy' && canMonitor ? 'hierarchy' : 'mine';

  const go = (next, extra = {}) => setParams({ view: next, ...extra }, { replace: false });
  const openLink = (id, origin) => go('link', { id, from: origin });
  const back = () => go(from);

  const tabs = [
    { id: 'mine', label: 'My shared links', icon: Link2 },
    ...(canMonitor ? [{ id: 'hierarchy', label: accountType === 'SUPER_ADMIN' ? 'Hierarchy monitoring' : 'My team’s links', icon: Network }] : []),
  ];

  const titles = {
    create: { title: 'Create sharing link', description: 'Share read-only reports with a CA or accountant. They can view, print and download, but never change anything.' },
    link: { title: 'Link details', description: 'Who shared what, with whom, and how the link has been used.' },
  };
  const header = titles[activeView] || {
    title: 'Accountant & CA Access',
    description: canMonitor
      ? 'Share read-only reports with your CA or accountant, and monitor the links created in your hierarchy.'
      : 'Share read-only reports with your CA or accountant through a secure link.',
  };

  return (
    <div className="flex-1 bg-[#F8F9FB] p-4 sm:p-5 overflow-y-auto space-y-4 font-sans min-w-0">
      <PageSectionHeader
        icon={FileBarChart}
        title={header.title}
        description={header.description}
        onBack={activeView === 'create' || activeView === 'link' ? back : undefined}
        backLabel="Back to links"
        tabs={activeView === 'mine' || activeView === 'hierarchy' ? tabs : undefined}
        activeTab={activeView}
        onTabChange={(id) => go(id)}
        tabsLabel="Accountant & CA Access views"
        actions={activeView !== 'create' ? (
          <button type="button" className={primaryButton} onClick={() => go('create')}>
            <Plus className="h-4 w-4" />Create sharing link
          </button>
        ) : null}
      />

      {activeView === 'create' && (
        <CreateShareLink
          onCancel={back}
          onDone={(id) => {
            setRefreshKey((k) => k + 1);
            if (id) openLink(id, 'mine');
            else go('mine');
          }}
        />
      )}
      {activeView === 'link' && linkId && <ShareLinkDetail key={linkId} linkId={linkId} onChanged={() => setRefreshKey((k) => k + 1)} />}
      {(activeView === 'mine' || activeView === 'hierarchy') && (
        <ShareLinksList
          key={activeView}
          scope={activeView}
          refreshKey={refreshKey}
          onOpen={(id) => openLink(id, activeView)}
          onCreate={() => go('create')}
        />
      )}
    </div>
  );
}
