import { FileSpreadsheet, FileText, Trash2, Users, Wrench } from 'lucide-react';
import React from 'react';

import AccountantAccessView from './utilities/AccountantAccessView';
import BarcodeGeneratorView from './utilities/BarcodeGeneratorView';
import BulkUpdateItemsView from './utilities/bulkUpdate/BulkUpdateItemsView';
import CloseFinancialYearView from './utilities/CloseFinancialYearView';
import ExportItemsView from './utilities/ExportItemsView';
import ExportsToTallyView from './utilities/ExportsToTallyView';
import ImportItemsView from './utilities/ImportItemsView';
import ImportPartiesView from './utilities/ImportPartiesView';
import RecycleBinView from './utilities/RecycleBinView';
import SetUpBusinessView from './utilities/SetUpBusinessView';
import TrackSalesmenView from './utilities/TrackSalesmenView';
import PageSectionHeader from '../common/PageSectionHeader';

export default function UtilitiesSubView({ subRoute, onNavigateBack, onNavigateToCreateSale, onNavigateToCreatePurchase }) {
  if (subRoute === 'import-items') {
    return <ImportItemsView onNavigateBack={onNavigateBack} />;
  }
  if (subRoute === 'export-items') {
    return <ExportItemsView onNavigateBack={onNavigateBack} onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} />;
  }
  if (subRoute === 'import-parties') {
    return <ImportPartiesView onNavigateBack={onNavigateBack} />;
  }
  if (subRoute === 'setup-business') {
    return <SetUpBusinessView onNavigateBack={onNavigateBack} />;
  }
  if (subRoute === 'accountant-access') {
    return <AccountantAccessView />;
  }
  if (subRoute === 'barcode-generator') {
    return <BarcodeGeneratorView />;
  }
  if (subRoute === 'update-items-bulk') {
    return <BulkUpdateItemsView />;
  }
  if (subRoute === 'track-salesmen') {
    return <TrackSalesmenView onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} />;
  }
  if (subRoute === 'exports-tally') {
    return <ExportsToTallyView onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} />;
  }
  if (subRoute === 'recycle-bin') {
    return <RecycleBinView onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} />;
  }
  if (subRoute === 'close-financial-year') {
    return <CloseFinancialYearView onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} />;
  }

  const titlesMap = {
    'update-items-bulk': { title: 'Update Items In Bulk', icon: Wrench, desc: 'Mass edit product prices, GST rates, and stock values.' },
    'import-parties': { title: 'Import Parties from Excel', icon: Users, desc: 'Import customer & supplier contact lists.' },
    'track-salesmen': { title: 'Track Salesmen & Commissions', icon: Users, desc: 'Monitor individual salesman sales totals and commissions.' },
    'exports-tally': { title: 'Exports To Tally (XML / Excel)', icon: FileText, desc: 'Generate TallyPrime compatible XML files for seamless transfer.' },
    'export-items': { title: 'Export Items Data', icon: FileSpreadsheet, desc: 'Export full item list to Excel format.' },
    'verify-data': { title: 'Verify My Data Integrity', icon: Wrench, desc: 'Run automated audit checks for missing transactions or errors.' },
    'recycle-bin': { title: 'Recycle Bin & Trash', icon: Trash2, desc: 'View and restore soft-deleted invoices or items.' },
    'close-financial-year': { title: 'Close Financial Year Wizard', icon: Wrench, desc: 'Carry forward stock balances & reset transaction serial numbers.' },
  };

  const currentInfo = titlesMap[subRoute] || titlesMap['update-items-bulk'];
  const Icon = currentInfo.icon;

  return (
    <div className="flex-1 bg-[#eef2f6] p-5 overflow-y-auto space-y-4 font-sans">
      {/* Header Bar */}
      <PageSectionHeader
        icon={Icon}
        title={currentInfo.title}
        description={currentInfo.desc}
        actions={<>
        <button className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-full shadow-sm transition cursor-pointer">
          Launch Utility Tool
        </button>
        </>}
      />

      {/* Helper Card */}
      <div className="bg-white p-6 rounded-sm border border-slate-200 shadow-2xs space-y-3">
        <h3 className="text-sm font-bold text-slate-800">Quick Guide</h3>
        <p className="text-xs text-slate-600 leading-relaxed">
          Use this utility tool to automate bulk operations, maintain accounting compliance, and integrate with external software like Tally.
        </p>
      </div>
    </div>
  );
}
