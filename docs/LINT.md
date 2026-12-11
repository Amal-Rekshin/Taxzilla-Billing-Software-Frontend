# Lint (oxlint)

`npm run lint` must report 0 warnings and 0 errors.

## Rules that are on

Everything oxlint enables by default (correctness: unused variables and imports, unreachable code, duplicate keys,
constant expressions, undefined names, rules of hooks, direct state mutation, ...). Unused parameters and variables
that must stay (a rest pattern that strips a prop, a call kept for its effect) start with `_`.

## Rules that are off, and why

| Rule | Why |
|---|---|
| `react/set-state-in-effect`, `react/purity`, `react/static-components`, `react/immutability`, `react/refs`, `react/globals`, `react/preserve-manual-memoization`, `react/incompatible-library` | React Compiler readiness. The app is not built with the React Compiler; these flag valid React (setState in an effect, `Date.now()` in render, ...). Rewriting ~320 sites before UAT was judged riskier than useful. Turn them on together with the compiler. |
| `react/only-export-components` | Dev-server hot reload only: a module that exports helpers next to a component reloads fully instead of in place. No effect on the build. |
| `react-hooks/exhaustive-deps` | Reviewed by category before UAT: the "unnecessary dependency" ones are deliberate cache-bust ticks (`storageTick`, `catalogVersion`), the "missing dependency" ones are one-shot loads that would refetch in a loop if the dependency were added. Each site is listed below for a post-UAT pass; fix one at a time with a test. |
| `react/no-this-in-sfc` (tests only) | Test doubles built as function constructors. |

## exhaustive-deps sites to review after UAT

- `src/App.jsx:1085` React Hook useEffect has missing dependencies: 'location.pathname', and 'navigate'
- `src/App.jsx:1100` React Hook useEffect has missing dependencies: 'auth.isDeveloper', 'auth.isOwner', 'auth.user', 'auth.accountType', and 'auth.isSuperAdmin'
- `src/components/common/AppMonthPicker.jsx:68` React Hook useEffect has a missing dependency: 'getInitialYear'
- `src/components/common/AppMonthPicker.jsx:115` React Hook useEffect has a missing dependency: 'updatePopoverPos'
- `src/components/common/QuickCalculatorModal.jsx:184` React Hook useEffect has missing dependencies: 'handleButtonClick', and 'onClose'
- `src/components/common/TransactionGrid.jsx:168` React Hook useMemo has unnecessary dependency: catalogVersion
- `src/components/common/TransactionGrid.jsx:282` React Hook useCallback has unnecessary dependency: godown
- `src/components/common/TransactionGrid.jsx:388` React Hook useCallback has unnecessary dependency: godown
- `src/components/views/accounting/JournalEntriesView.jsx:248` React hook useMemo depends on `firms`, which changes every render
- `src/components/views/cashbank/BankAccountsView.jsx:143` React Hook useMemo has unnecessary dependency: bankAccounts
- `src/components/views/developer/DeveloperBackupsView.jsx:210` React hook useMemo depends on `rawBackups`, which changes every render
- `src/components/views/developer/DeveloperBackupsView.jsx:222` React hook useMemo depends on `rawBackups`, which changes every render
- `src/components/views/developer/DeveloperBackupsView.jsx:235` React Hook useEffect has a missing dependency: 'handleCloseInspector'
- `src/components/views/developer/DeveloperBackupsView.jsx:244` React Hook useEffect has a missing dependency: 'handleCloseInspector'
- `src/components/views/developer/DeveloperEmailManagementView.jsx:109` React Hook useEffect has a missing dependency: 'fetchLogs'
- `src/components/views/developer/DeveloperIntegrityView.jsx:167` React hook useMemo depends on `runs`, which changes every render
- `src/components/views/developer/DeveloperIntegrityView.jsx:178` React hook useMemo depends on `runs`, which changes every render
- `src/components/views/developer/DeveloperTenantsView.jsx:82` React hook useMemo depends on `tenants`, which changes every render
- `src/components/views/developer/api-explorer/ApiExplorerView.jsx:143` React Hook useEffect has a missing dependency: 'handleSelectEndpoint'
- `src/components/views/items/GodownManagementView.jsx:103` React Hook useMemo has unnecessary dependency: godowns
- `src/components/views/owner/OwnerEmailManagementView.jsx:136` React Hook useEffect has a missing dependency: 'fetchLogs'
- `src/components/views/owner/OwnerMenuCatalogView.jsx:56` React Hook useEffect has a missing dependency: 'expandedNodes.size'
- `src/components/views/owner/OwnerNotificationBell.jsx:38` React Hook useCallback has a missing dependency: 'isBlocked'
- `src/components/views/owner/OwnerNotificationBell.jsx:51` React Hook useCallback has a missing dependency: 'isBlocked'
- `src/components/views/owner/OwnerSuperAdminActivityView.jsx:83` React Hook useEffect has a missing dependency: 'selectedSuperAdminId'
- `src/components/views/owner/OwnerSuperAdminsView.jsx:166` React hook useMemo depends on `templates`, which changes every render
- `src/components/views/owner/OwnerSuperAdminsView.jsx:169` React Hook useEffect has a missing dependency: 'createForm.templateIds.length'
- `src/components/views/owner/SidebarAccessControlView.jsx:117` React Hook useEffect has a missing dependency: 'expandedGroups.size'
- `src/components/views/parties/PartyDetailsView.jsx:255` React Hook useMemo has unnecessary dependency: salesStorageTick
- `src/components/views/purchases/ExpensesView.jsx:261` React hook useMemo depends on `activeRecords`, which changes every render
- `src/components/views/purchases/PaymentOutView.jsx:149` React hook useMemo depends on `activeRecords`, which changes every render
- `src/components/views/purchases/PaymentOutView.jsx:254` React hook useMemo depends on `activeRecords`, which changes every render
- `src/components/views/purchases/PurchaseOrderView.jsx:201` React hook useMemo depends on `activeRecords`, which changes every render
- `src/components/views/purchases/PurchaseOrderView.jsx:313` React hook useMemo depends on `activeRecords`, which changes every render
- `src/components/views/reports/BillWiseProfitReportView.jsx:207` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/reports/CashFlowReportView.jsx:319` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/reports/ConsumptionReportView.jsx:162` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/reports/Gstr2ReportView.jsx:197` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/reports/Gstr3BReportView.jsx:491` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/reports/Gstr9ReportView.jsx:164` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/reports/Gstr9ReportView.jsx:179` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/reports/Gstr9ReportView.jsx:191` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/reports/ItemBatchReportView.jsx:61` React Hook useMemo has unnecessary dependency: catalogVersion
- `src/components/views/reports/ItemBatchReportView.jsx:66` React Hook useMemo has unnecessary dependency: catalogVersion
- `src/components/views/reports/ItemReportByPartyReportView.jsx:171` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/reports/ItemSerialReportView.jsx:53` React Hook useMemo has unnecessary dependency: catalogVersion
- `src/components/views/reports/ItemSerialReportView.jsx:58` React Hook useMemo has unnecessary dependency: catalogVersion
- `src/components/views/reports/PartyReportByItemReportView.jsx:252` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/reports/PartyReportByItemReportView.jsx:283` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/reports/PartyReportByItemReportView.jsx:304` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/reports/SacReportView.jsx:112` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/reports/SaleSummaryByHsnReportView.jsx:124` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/reports/StockTransferReportView.jsx:193` React Hook useMemo has unnecessary dependency: storageTick
- `src/components/views/sales/CreateDeliveryChallanFull.jsx:892` React Hook useEffect has missing dependencies: 'handleShare', 'handleSaveAndNew', and 'handlePrint'
- `src/components/views/sales/CreateSaleInvoiceFull.jsx:1227` React Hook useMemo has unnecessary dependency: catalogVersion
- `src/components/views/sales/GstModelDocumentsView.jsx:693` React Hook useEffect has a missing dependency: 'selectedRecords'
- `src/components/views/sales/SaleReturnView.jsx:162` React hook useMemo depends on `activeRecords`, which changes every render
- `src/components/views/sales/SaleReturnView.jsx:311` React hook useMemo depends on `activeRecords`, which changes every render
- `src/components/views/sales/TaxzillaPosView.jsx:443` React Hook useEffect has missing dependencies: 'handleAddNewTab', 'handleOpenUnitModal', 'handleRemoveCurrentItem', 'handleSaveAndPrint', 'updateCurrentTab', 'settings.enableLoyaltyPoints', 'handleCloseTab', 'handleSaveAndNewBill', 'settings.primaryAction', and 'settings.billDiscount'
- `src/components/views/sales/TaxzillaPosView.jsx:469` React hook useEffect depends on `billItems`, which changes every render
- `src/components/views/settings/ThermalPrintSettings.jsx:60` React Hook useEffect has a missing dependency: 'setSettings'
- `src/components/views/superadmin/CommunicationCenterView.jsx:198` React Hook useEffect has missing dependencies: 'loadEmailOutbox', and 'loadTemplates'
- `src/components/views/superadmin/CustomerSupportView.jsx:158` React Hook useEffect has a missing dependency: 'waiting48hFilter'
- `src/components/views/superadmin/HelpDocumentationView.jsx:183` React Hook useCallback has missing dependencies: 'selectedRunbook.slug', and 'selectedRunbook'
- `src/components/views/superadmin/PlatformAnalyticsView.jsx:272` React hook useMemo depends on `chartSeries`, which changes every render
- `src/components/views/superadmin/PlatformBillingView.jsx:60` React Hook useCallback has a missing dependency: 'isOwner'
- `src/components/views/superadmin/PlatformPaymentsView.jsx:40` React Hook useEffect has a missing dependency: 'statusFilter'
- `src/components/views/sync/SyncShareView.jsx:265` React hook useMemo depends on `currentUser`, which changes every render
- `src/components/views/utilities/ImportItemsView.jsx:653` React Hook useEffect has a missing dependency: 'handleSaveItems'
- `src/context/AuthContext.jsx:85` React Hook useCallback has a missing dependency: 'applyServerMenuKeys'
- `src/context/AuthContext.jsx:189` React Hook useEffect has a missing dependency: 'applyServerMenuKeys'
- `src/context/AuthContext.jsx:239` React Hook useEffect has missing dependencies: 'menuKeys', and 'applyServerMenuKeys'
- `src/context/AuthContext.jsx:424` React Hook useMemo has a missing dependency: 'ROLE_LEVEL_MAP'
- `src/context/AuthContext.jsx:708` React Hook useCallback has unnecessary dependency: isPlanExpired
- `src/context/AuthContext.jsx:800` React Hook useMemo has a missing dependency: 'effectiveReadOnly'
- `src/hooks/useAssignedFirms.js:26` React hook useMemo depends on `rawFirms`, which changes every render
- `src/hooks/useVoucherRows.js:322` React Hook useCallback has unnecessary dependency: catalogVersion
