import React from 'react';
import AutoBackupView from './sync/AutoBackupView';
import BackupComputerView from './sync/BackupComputerView';
import BackupDriveView from './sync/BackupDriveView';
import RestoreBackupView from './sync/RestoreBackupView';
import SyncShareView from './sync/SyncShareView';

export default function SyncSubView({ subRoute, onNavigateToSale, onNavigateToPurchase }) {
  switch (subRoute) {
    case 'auto-backup':
      return <AutoBackupView onNavigateToSale={onNavigateToSale} onNavigateToPurchase={onNavigateToPurchase} />;
    case 'backup-computer':
      return <BackupComputerView onNavigateToSale={onNavigateToSale} onNavigateToPurchase={onNavigateToPurchase} />;
    case 'backup-drive':
      return <BackupDriveView onNavigateToSale={onNavigateToSale} onNavigateToPurchase={onNavigateToPurchase} />;
    case 'restore-backup':
      return <RestoreBackupView onNavigateToSale={onNavigateToSale} onNavigateToPurchase={onNavigateToPurchase} />;
    case 'sync':
    case 'sync-share':
    default:
      return <SyncShareView onNavigateToSale={onNavigateToSale} onNavigateToPurchase={onNavigateToPurchase} />;
  }
}
