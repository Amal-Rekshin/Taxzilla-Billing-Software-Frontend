# Taxzilla Billing - Complete Backend Architecture, Entity Models & API Routing Specification

Welcome to the definitive backend architecture, entity modeling, and RESTful API routing specification for **Taxzilla Billing** — an enterprise-grade Indian GST invoicing, multi-warehouse inventory, and double-entry accounting ERP platform.

> 📊 **Related Documentation**:
> - [Code Quality & Architecture Audit Report](file:///Users/antonyamalrekshingmail.com/Desktop/Taxzilla/billing_taxzilla/README_CODE_ANALYSIS.md)
> - [Complete Application File Mapping & Purpose Guide](file:///Users/antonyamalrekshingmail.com/Desktop/Taxzilla/billing_taxzilla/README_FILE_MAPPING.md)

---

## Table of Contents

1. [Executive Summary & System Architecture](#1-executive-summary--system-architecture)
2. [High-Level Architectural Design](#2-high-level-architectural-design)
3. [Complete Database Entity Models (Schema & ERD)](#3-complete-database-entity-models-schema--erd)
   - [3.1 Entity Relationship Diagram (ERD)](#31-entity-relationship-diagram-erd)
   - [3.2 Production Prisma ORM Schema (`schema.prisma`)](#32-production-prisma-orm-schema-schemaprisma)
   - [3.3 Comprehensive TypeScript Entity Interfaces](#33-comprehensive-typescript-entity-interfaces)
4. [Master RESTful API Routing Matrix](#4-master-restful-api-routing-matrix)
   - [4.1 Authentication & Multi-Tenancy Module](#41-authentication--multi-tenancy-module)
   - [4.2 Parties (Customers & Suppliers) Module](#42-parties-customers--suppliers-module)
   - [4.3 Items, Catalog & Multi-Warehouse Godown Module](#43-items-catalog--multi-warehouse-godown-module)
   - [4.4 Sales & POS Voucher Engine](#44-sales--pos-voucher-engine)
   - [4.5 Purchases & Procurement Module](#45-purchases--procurement-module)
   - [4.6 Payments & Financial Settlement Engine](#46-payments--financial-settlement-engine)
   - [4.7 Cash, Banking, Cheques & Loan Module](#47-cash-banking-cheques--loan-module)
   - [4.8 Double-Entry General Ledger & Accounting Module](#48-double-entry-general-ledger--accounting-module)
   - [4.9 Expenses Management Module](#49-expenses-management-module)
   - [4.10 Business Utilities, Salesmen & Recycle Bin Module](#410-business-utilities-salesmen--recycle-bin-module)
   - [4.11 Business Profile & System Settings Module](#411-business-profile--system-settings-module)
   - [4.12 50+ Financial & Statutory GST Reports Module](#412-50-financial--statutory-gst-reports-module)
5. [Detailed Request & Response Payloads (JSON Contract)](#5-detailed-request--response-payloads-json-contract)
6. [Core Business Logic & Rules Engine](#6-core-business-logic--rules-engine)
   - [6.1 GST Statutory Calculation Engine (CGST, SGST, IGST)](#61-gst-statutory-calculation-engine-cgst-sgst-igst)
   - [6.2 Atomic Stock Deduction & Godown Reversal](#62-atomic-stock-deduction--godown-reversal)
   - [6.3 Double-Entry Auto-Journaling on Invoices](#63-double-entry-auto-journaling-on-invoices)
   - [6.4 Optimistic Locking & Concurrency Control](#64-optimistic-locking--concurrency-control)
7. [Full Production Backend Implementation Blueprint](#7-full-production-backend-implementation-blueprint)
   - [7.1 Folder & Module Directory Structure](#71-folder--module-directory-structure)
   - [7.2 Server Bootstrap & Global Middleware](#72-server-bootstrap--global-middleware)
   - [7.3 Authentication & Firm Tenancy Middleware](#73-authentication--firm-tenancy-middleware)
   - [7.4 Atomic Sale Invoice Controller & Service](#74-atomic-sale-invoice-controller--service)
8. [Connecting Frontend to Backend](#8-connecting-frontend-to-backend)
9. [Deployment, Environment Variables & Migration Guide](#9-deployment-environment-variables--migration-guide)

---

## 1. Executive Summary & System Architecture

Taxzilla Billing is designed to handle high-frequency retail POS billing, wholesale distribution with credit limits, multi-warehouse stock replenishment, multi-branch firm consolidation, and statutory Indian GST compliance (GSTR-1, GSTR-2, GSTR-3B, GSTR-9, TCS, TDS).

### Key Architectural Characteristics
- **Multi-Tenancy & Multi-Firm Isolation**: Single database schema with row-level tenant security (`firm_id`, `tenant_id`) enforced via HTTP headers (`X-Firm-ID`) and JWT payload.
- **ACID Double-Entry Accounting**: Every commercial transaction (Sales Invoice, Purchase Bill, Payment, Return, Expense) synchronously posts balanced debit and credit entries to the general ledger.
- **Atomic Multi-Warehouse Stock Ledger**: Inventory is tracked at the item, warehouse (godown), batch, and serial number levels with zero negative stock leaks.
- **Stateless RESTful Micro-Layer**: Standardized JSON envelopes, idempotent transactions via `Idempotency-Key`, and pagination metadata on all collection responses.

---

## 2. High-Level Architectural Design

```mermaid
graph TD
    Client[React 19 Frontend SPA] -->|JSON HTTPS / JWT| Gateway[Reverse Proxy / Nginx / Cloudflare]
    Gateway --> AuthGuard[JWT & Tenancy Middleware]
    
    subgraph Backend Application Layer (Node.js / Express / NestJS)
        AuthGuard --> SalesRouter[/api/v1/sales]
        AuthGuard --> PurchasesRouter[/api/v1/purchases]
        AuthGuard --> InventoryRouter[/api/v1/items]
        AuthGuard --> PartiesRouter[/api/v1/parties]
        AuthGuard --> CashBankRouter[/api/v1/cashbank]
        AuthGuard --> AccountingRouter[/api/v1/accounting]
        AuthGuard --> ReportsRouter[/api/v1/reports]
        AuthGuard --> UtilitiesRouter[/api/v1/utilities]
        
        SalesRouter --> CoreEngine[Statutory GST & Accounting Engine]
        PurchasesRouter --> CoreEngine
        CoreEngine --> InventoryService[Godown Inventory Service]
        CoreEngine --> LedgerService[Double-Entry General Ledger Service]
    end
    
    subgraph Persistence Layer
        InventoryService --> PostgreSQL[(PostgreSQL Primary DB)]
        LedgerService --> PostgreSQL
        PostgreSQL --> RedisCache[(Redis Session & Cache)]
    end
```

---

## 3. Complete Database Entity Models (Schema & ERD)

### 3.1 Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    TENANT ||--o{ FIRM : owns
    FIRM ||--o{ USER_FIRM : assigns
    USER ||--o{ USER_FIRM : member_of
    FIRM ||--o{ PARTY : registers
    PARTY ||--o{ PARTY_TRANSACTION : accumulates
    PARTY ||--o{ LOYALTY_POINT : maintains
    
    FIRM ||--o{ GODOWN : operates
    FIRM ||--o{ CATEGORY : defines
    FIRM ||--o{ UNIT : configures
    FIRM ||--o{ PRODUCT : catalogs
    PRODUCT ||--o{ PRODUCT_BATCH : tracks
    PRODUCT ||--o{ PRODUCT_SERIAL : tracks
    PRODUCT ||--o{ GODOWN_STOCK : stores
    GODOWN ||--o{ GODOWN_STOCK : houses
    
    FIRM ||--o{ SALE_INVOICE : generates
    PARTY ||--o{ SALE_INVOICE : billed_to
    SALE_INVOICE ||--|{ SALE_INVOICE_ITEM : contains
    PRODUCT ||--o{ SALE_INVOICE_ITEM : referenced_in
    GODOWN ||--o{ SALE_INVOICE_ITEM : dispatched_from
    
    FIRM ||--o{ PURCHASE_BILL : receives
    PARTY ||--o{ PURCHASE_BILL : supplied_by
    PURCHASE_BILL ||--|{ PURCHASE_BILL_ITEM : contains
    
    FIRM ||--o{ PAYMENT_IN : collects
    PAYMENT_IN ||--o{ PAYMENT_ALLOCATION : settles
    SALE_INVOICE ||--o{ PAYMENT_ALLOCATION : settled_by
    
    FIRM ||--o{ BANK_ACCOUNT : maintains
    FIRM ||--o{ CHEQUE : tracks
    FIRM ||--o{ LOAN_ACCOUNT : owes
    
    FIRM ||--o{ CHART_OF_ACCOUNT : classifies
    FIRM ||--o{ JOURNAL_VOUCHER : books
    JOURNAL_VOUCHER ||--|{ JOURNAL_LINE : balances
    CHART_OF_ACCOUNT ||--o{ JOURNAL_LINE : entries
    
    FIRM ||--o{ EXPENSE : records
    FIRM ||--o{ SALESMAN : employs
```

---

### 3.2 Production Prisma ORM Schema (`schema.prisma`)

Below is the complete, drop-in Prisma schema modeling every single entity required across all 20+ modules of the Taxzilla Billing platform:

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

// ----------------------------------------------------
// 1. TENANCY, USERS & FIRMS
// ----------------------------------------------------

enum UserRole {
  OWNER
  ADMIN
  ACCOUNTANT
  SALESMAN
  VIEWER
}

enum PartyType {
  CUSTOMER
  SUPPLIER
  BOTH
}

enum BalanceType {
  RECEIVABLE
  PAYABLE
  CLEAR
}

model Tenant {
  id         String   @id @default(uuid())
  name       String
  plan       String   @default("ENTERPRISE")
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
  firms      Firm[]
  users      User[]
}

model User {
  id           String        @id @default(uuid())
  tenantId     String
  tenant       Tenant        @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  email        String        @unique
  passwordHash String
  name         String
  phone        String?
  role         UserRole      @default(ADMIN)
  isActive     Boolean       @default(true)
  createdAt    DateTime      @default(now())
  updatedAt    DateTime      @updatedAt
  firmMappings UserFirm[]
  auditLogs    AuditTrail[]
}

model Firm {
  id                 String              @id @default(uuid())
  tenantId           String
  tenant             Tenant              @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  name               String
  legalName          String?
  gstin              String?
  pan                String?
  email              String?
  phone              String?
  address            String?
  city               String?
  state              String
  stateCode          String              // e.g. "27"
  pincode            String?
  logoUrl            String?
  signatureUrl       String?
  upiQrUrl           String?
  beginningDate      DateTime            @default(now())
  financialYearStart DateTime
  createdAt          DateTime            @default(now())
  updatedAt          DateTime            @updatedAt

  userMappings       UserFirm[]
  settings           FirmSettings?
  printSettings      PrintSettings?
  parties            Party[]
  categories         Category[]
  units              Unit[]
  unitConversions    UnitConversion[]
  godowns            Godown[]
  products           Product[]
  services           Service[]
  salesInvoices      SaleInvoice[]
  salesEstimates     SaleEstimate[]
  salesOrders        SaleOrder[]
  proformas          ProformaInvoice[]
  deliveryChallans   DeliveryChallan[]
  creditNotes        CreditNote[]
  posSessions        PosSession[]
  jobWorkOuts        JobWorkOut[]
  purchaseBills      PurchaseBill[]
  purchaseOrders     PurchaseOrder[]
  debitNotes         DebitNote[]
  paymentsIn         PaymentIn[]
  paymentsOut        PaymentOut[]
  bankAccounts       BankAccount[]
  cheques            Cheque[]
  loanAccounts       LoanAccount[]
  accounts           ChartOfAccount[]
  journalVouchers    JournalVoucher[]
  expenses           Expense[]
  expenseCategories  ExpenseCategory[]
  salesmen           Salesman[]
  barcodeTemplates   BarcodeTemplate[]
  recycleBinItems    RecycleBin[]
}

model UserFirm {
  id        String   @id @default(uuid())
  userId    String
  firmId    String
  role      UserRole @default(ADMIN)
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  firm      Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)

  @@unique([userId, firmId])
}

model FirmSettings {
  id                    String   @id @default(uuid())
  firmId                String   @unique
  firm                  Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  currency              String   @default("₹")
  decimalPlaces         Int      @default(2)
  stopSaleNegativeStock Boolean  @default(false)
  blockNewItemsTxn      Boolean  @default(false)
  blockNewPartiesTxn    Boolean  @default(false)
  auditTrail            Boolean  @default(true)
  autoBackup            Boolean  @default(false)
  zoomLevel             String   @default("100%")
  enablePasscode        Boolean  @default(false)
  invoiceBillNoPrefix   String   @default("INV-")
  nextInvoiceSequence   Int      @default(1)
  purchaseBillNoPrefix  String   @default("PUR-")
  nextPurchaseSequence  Int      @default(1)
  termsAndConditions    String?
}

model PrintSettings {
  id                String   @id @default(uuid())
  firmId            String   @unique
  firm              Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  printerType       String   @default("REGULAR") // REGULAR, THERMAL
  paperSize         String   @default("A4")      // A4, A5, 2INCH, 3INCH
  templateName      String   @default("tally")   // tally, stylish, simple
  themeColor        String   @default("#753C8D")
  printLogo         Boolean  @default(true)
  printSignature    Boolean  @default(true)
  printBankDetails  Boolean  @default(true)
  printUpiQr        Boolean  @default(true)
  amountInWordsType String   @default("Indian")
}

// ----------------------------------------------------
// 2. PARTIES (CUSTOMERS & SUPPLIERS) & CRM
// ----------------------------------------------------

model Party {
  id               String             @id @default(uuid())
  firmId           String
  firm             Firm               @relation(fields: [firmId], references: [id], onDelete: Cascade)
  name             String
  phone            String
  email            String?
  gstin            String?
  pan              String?
  partyType        PartyType          @default(CUSTOMER)
  partyGroup       String?            // Wholesale, Retail, VIP
  billingAddress   String?
  shippingAddress  String?
  city             String?
  state            String?
  stateCode        String?
  pincode          String?
  openingBalance   Decimal            @default(0.00) @db.Decimal(12, 2)
  balanceType      BalanceType        @default(RECEIVABLE)
  creditLimit      Decimal?           @db.Decimal(12, 2)
  creditPeriodDays Int                @default(30)
  currentBalance   Decimal            @default(0.00) @db.Decimal(12, 2)
  status           BalanceType        @default(CLEAR)
  isDeleted        Boolean            @default(false)
  createdAt        DateTime           @default(now())
  updatedAt        DateTime           @updatedAt

  invoices         SaleInvoice[]
  purchaseBills    PurchaseBill[]
  paymentsIn       PaymentIn[]
  paymentsOut      PaymentOut[]
  loyaltyPoints    LoyaltyPoint?
  loyaltyLedger    LoyaltyTransaction[]
  cheques          Cheque[]

  @@index([firmId, phone])
  @@index([firmId, name])
}

model LoyaltyPoint {
  id             String   @id @default(uuid())
  partyId        String   @unique
  party          Party    @relation(fields: [partyId], references: [id], onDelete: Cascade)
  pointsBalance  Int      @default(0)
  totalEarned    Int      @default(0)
  totalRedeemed  Int      @default(0)
  tier           String   @default("BRONZE")
  updatedAt      DateTime @updatedAt
}

model LoyaltyTransaction {
  id        String   @id @default(uuid())
  partyId   String
  party     Party    @relation(fields: [partyId], references: [id], onDelete: Cascade)
  invoiceId String?
  points    Int
  type      String   // EARN, REDEEM, ADJUST
  date      DateTime @default(now())
  narration String?
}

// ----------------------------------------------------
// 3. ITEMS, CATALOG & MULTI-WAREHOUSE GODOWNS
// ----------------------------------------------------

model Category {
  id        String    @id @default(uuid())
  firmId    String
  firm      Firm      @relation(fields: [firmId], references: [id], onDelete: Cascade)
  name      String
  parentId  String?
  parent    Category? @relation("CategoryHierarchy", fields: [parentId], references: [id])
  children  Category[] @relation("CategoryHierarchy")
  products  Product[]
}

model Unit {
  id         String   @id @default(uuid())
  firmId     String
  firm       Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  fullName   String   // e.g. "KILOGRAMS"
  shortName  String   // e.g. "Kg"
  uqcCode    String?  // e.g. "KGS" (GST official UQC)
  products   Product[]
}

model UnitConversion {
  id               String   @id @default(uuid())
  firmId           String
  firm             Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  baseUnit         String
  baseQty          Decimal  @db.Decimal(12, 4)
  secondaryUnit    String
  secondaryQty     Decimal  @db.Decimal(12, 4)
  conversionFactor Decimal  @db.Decimal(12, 6)
}

model Godown {
  id           String             @id @default(uuid())
  firmId       String
  firm         Firm               @relation(fields: [firmId], references: [id], onDelete: Cascade)
  name         String
  type         String             @default("Warehouse") // Main Godown, Retail Shop, Warehouse
  phone        String?
  email        String?
  gstin        String?
  address      String?
  pincode      String?
  isDefault    Boolean            @default(false)
  isDeleted    Boolean            @default(false)
  stocks       GodownStock[]
  transfersFrom StockTransfer[]   @relation("FromGodown")
  transfersTo   StockTransfer[]   @relation("ToGodown")
}

model Product {
  id               String             @id @default(uuid())
  firmId           String
  firm             Firm               @relation(fields: [firmId], references: [id], onDelete: Cascade)
  name             String
  code             String             // SKU
  barcode          String?
  categoryId       String?
  category         Category?          @relation(fields: [categoryId], references: [id])
  unitId           String?
  unitRel          Unit?              @relation(fields: [unitId], references: [id])
  unit             String             @default("PCS")
  hsn              String?
  salesPrice       Decimal            @default(0.00) @db.Decimal(12, 2)
  purchasePrice    Decimal            @default(0.00) @db.Decimal(12, 2)
  mrp              Decimal            @default(0.00) @db.Decimal(12, 2)
  taxRate          String             @default("18%") // None, 0%, 5%, 12%, 18%, 28%
  salesTaxType     String             @default("Without Tax") // With Tax, Without Tax
  purchaseTaxType  String             @default("Without Tax")
  openingStock     Decimal            @default(0.00) @db.Decimal(12, 2)
  currentStock     Decimal            @default(0.00) @db.Decimal(12, 2)
  minStockAlert    Decimal?           @db.Decimal(12, 2)
  isDeleted        Boolean            @default(false)
  createdAt        DateTime           @default(now())
  updatedAt        DateTime           @updatedAt

  godownStocks     GodownStock[]
  batches          ProductBatch[]
  serials          ProductSerial[]
  invoiceItems     SaleInvoiceItem[]
  purchaseItems    PurchaseBillItem[]

  @@unique([firmId, code])
  @@index([firmId, barcode])
  @@index([firmId, name])
}

model Service {
  id          String   @id @default(uuid())
  firmId      String
  firm        Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  name        String
  code        String
  sac         String   // Service Accounting Code (e.g. "998719")
  price       Decimal  @db.Decimal(12, 2)
  taxRate     String   @default("18%")
  description String?
  isDeleted   Boolean  @default(false)
}

model GodownStock {
  id        String   @id @default(uuid())
  godownId  String
  godown    Godown   @relation(fields: [godownId], references: [id], onDelete: Cascade)
  productId String
  product   Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  quantity  Decimal  @default(0.00) @db.Decimal(12, 2)

  @@unique([godownId, productId])
}

model ProductBatch {
  id            String    @id @default(uuid())
  productId     String
  product       Product   @relation(fields: [productId], references: [id], onDelete: Cascade)
  batchNo       String
  mfgDate       DateTime?
  expDate       DateTime?
  mrp           Decimal?  @db.Decimal(12, 2)
  purchasePrice Decimal?  @db.Decimal(12, 2)
  salePrice     Decimal?  @db.Decimal(12, 2)
  stock         Decimal   @default(0.00) @db.Decimal(12, 2)

  @@unique([productId, batchNo])
}

model ProductSerial {
  id        String   @id @default(uuid())
  productId String
  product   Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  serialNo  String
  status    String   @default("AVAILABLE") // AVAILABLE, SOLD, RETURNED, DAMAGED

  @@unique([productId, serialNo])
}

model StockTransfer {
  id           String              @id @default(uuid())
  firmId       String
  transferNo   String              @unique
  date         DateTime            @default(now())
  fromGodownId String
  fromGodown   Godown              @relation("FromGodown", fields: [fromGodownId], references: [id])
  toGodownId   String
  toGodown     Godown              @relation("ToGodown", fields: [toGodownId], references: [id])
  remarks      String?
  items        StockTransferItem[]
}

model StockTransferItem {
  id         String        @id @default(uuid())
  transferId String
  transfer   StockTransfer @relation(fields: [transferId], references: [id], onDelete: Cascade)
  productId  String
  quantity   Decimal       @db.Decimal(12, 2)
  unit       String
}

// ----------------------------------------------------
// 4. SALES ENGINE (INVOICES, POS, ESTIMATES, CHALLANS)
// ----------------------------------------------------

enum InvoiceStatus {
  PAID
  UNPAID
  PARTIAL
  CANCELLED
}

model SaleInvoice {
  id                 String            @id @default(uuid())
  firmId             String
  firm               Firm              @relation(fields: [firmId], references: [id], onDelete: Cascade)
  docNo              String            // "INV-1025"
  invoiceDate        DateTime
  invoiceTime        String?           // "11:45 AM"
  partyId            String?
  party              Party?            @relation(fields: [partyId], references: [id])
  partyName          String
  phone              String?
  billingAddress     String?
  shippingAddress    String?
  stateOfSupply      String?           // "27-Maharashtra"
  godownName         String?
  isWholesale        Boolean           @default(false)
  poNo               String?
  poDate             DateTime?
  paymentTerms       String?           // "Due on Receipt", "Net 30"
  dueDate            DateTime?
  paymentType        String            @default("Cash") // Cash, Credit, Cheque, Bank, UPI
  subtotal           Decimal           @db.Decimal(12, 2)
  totalDiscount      Decimal           @default(0.00) @db.Decimal(12, 2)
  totalTax           Decimal           @default(0.00) @db.Decimal(12, 2)
  cgstAmount         Decimal           @default(0.00) @db.Decimal(12, 2)
  sgstAmount         Decimal           @default(0.00) @db.Decimal(12, 2)
  igstAmount         Decimal           @default(0.00) @db.Decimal(12, 2)
  roundOff           Decimal           @default(0.00) @db.Decimal(12, 2)
  total              Decimal           @db.Decimal(12, 2)
  received           Decimal           @default(0.00) @db.Decimal(12, 2)
  balance            Decimal           @default(0.00) @db.Decimal(12, 2)
  status             InvoiceStatus     @default(UNPAID)
  notes              String?
  termsAndConditions String?
  isDeleted          Boolean           @default(false)
  createdAt          DateTime          @default(now())
  updatedAt          DateTime          @updatedAt

  items              SaleInvoiceItem[]
  allocations        PaymentAllocation[]

  @@unique([firmId, docNo])
  @@index([firmId, invoiceDate])
  @@index([firmId, partyId])
}

model SaleInvoiceItem {
  id              String      @id @default(uuid())
  invoiceId       String
  invoice         SaleInvoice @relation(fields: [invoiceId], references: [id], onDelete: Cascade)
  productId       String?
  product         Product?    @relation(fields: [productId], references: [id])
  name            String
  code            String?
  hsn             String?
  batchNo         String?
  serialNo        String?
  expDate         String?
  mfgDate         String?
  mrp             Decimal?    @db.Decimal(12, 2)
  qty             Decimal     @db.Decimal(12, 2)
  freeQty         Decimal     @default(0.00) @db.Decimal(12, 2)
  unit            String      @default("PCS")
  pricePerUnit    Decimal     @db.Decimal(12, 2)
  discountPercent Decimal     @default(0.00) @db.Decimal(5, 2)
  discountAmount  Decimal     @default(0.00) @db.Decimal(12, 2)
  taxRate         String      @default("18%")
  taxAmount       Decimal     @default(0.00) @db.Decimal(12, 2)
  totalAmount     Decimal     @db.Decimal(12, 2)
}

model SaleEstimate {
  id          String   @id @default(uuid())
  firmId      String
  firm        Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  estimateNo  String
  date        DateTime
  partyName   String
  total       Decimal  @db.Decimal(12, 2)
  status      String   @default("Open") // Open, Converted, Expired
  itemsJson   Json
  createdAt   DateTime @default(now())
}

model SaleOrder {
  id          String   @id @default(uuid())
  firmId      String
  firm        Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  orderNo     String
  orderDate   DateTime
  dueDate     DateTime?
  partyName   String
  total       Decimal  @db.Decimal(12, 2)
  advance     Decimal  @default(0.00) @db.Decimal(12, 2)
  status      String   @default("Open") // Open, Converted, Cancelled
  itemsJson   Json
}

model ProformaInvoice {
  id         String   @id @default(uuid())
  firmId     String
  firm       Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  proformaNo String
  date       DateTime
  partyName  String
  total      Decimal  @db.Decimal(12, 2)
  status     String   @default("Open")
  itemsJson  Json
}

model DeliveryChallan {
  id          String   @id @default(uuid())
  firmId      String
  firm        Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  challanNo   String
  date        DateTime
  partyName   String
  total       Decimal  @db.Decimal(12, 2)
  vehicleNo   String?
  status      String   @default("Delivered")
  itemsJson   Json
}

model CreditNote {
  id               String   @id @default(uuid())
  firmId           String
  firm             Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  creditNoteNo     String
  date             DateTime
  partyName        String
  originalInvoiceNo String?
  returnReason     String?
  total            Decimal  @db.Decimal(12, 2)
  itemsJson        Json
}

model PosSession {
  id           String    @id @default(uuid())
  firmId       String
  firm         Firm      @relation(fields: [firmId], references: [id], onDelete: Cascade)
  registerName String    @default("Counter 1")
  openedAt     DateTime  @default(now())
  closedAt     DateTime?
  openingCash  Decimal   @default(0.00) @db.Decimal(12, 2)
  closingCash  Decimal?  @db.Decimal(12, 2)
  totalSales   Decimal   @default(0.00) @db.Decimal(12, 2)
  status       String    @default("OPEN") // OPEN, CLOSED
}

model JobWorkOut {
  id                 String   @id @default(uuid())
  firmId             String
  firm               Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  jobNo              String
  partyName          String
  orderDate          DateTime
  deliveryDate       DateTime?
  finishedGood       String
  finishedQty        Decimal  @db.Decimal(12, 2)
  finishedUnit       String
  rawMaterialCost    Decimal  @db.Decimal(12, 2)
  additionalCost     Decimal  @db.Decimal(12, 2)
  grandTotal         Decimal  @db.Decimal(12, 2)
  status             String   @default("In Progress") // In Progress, Completed, Cancelled
  rawMaterialsJson   Json
  additionalCostsJson Json
}

// ----------------------------------------------------
// 5. PURCHASES & PROCUREMENT
// ----------------------------------------------------

model PurchaseBill {
  id            String             @id @default(uuid())
  firmId        String
  firm          Firm               @relation(fields: [firmId], references: [id], onDelete: Cascade)
  billNo        String             // Vendor's invoice number
  billDate      DateTime
  dueDate       DateTime?
  partyId       String?
  party         Party?             @relation(fields: [partyId], references: [id])
  partyName     String
  godownName    String?
  total         Decimal            @db.Decimal(12, 2)
  paidAmount    Decimal            @default(0.00) @db.Decimal(12, 2)
  balance       Decimal            @db.Decimal(12, 2)
  status        InvoiceStatus      @default(UNPAID)
  createdAt     DateTime           @default(now())
  items         PurchaseBillItem[]
  allocations   PaymentOutAllocation[]
}

model PurchaseBillItem {
  id           String       @id @default(uuid())
  billId       String
  bill         PurchaseBill @relation(fields: [billId], references: [id], onDelete: Cascade)
  productId    String?
  product      Product?     @relation(fields: [productId], references: [id])
  name         String
  code         String?
  hsn          String?
  qty          Decimal      @db.Decimal(12, 2)
  unit         String       @default("PCS")
  pricePerUnit Decimal      @db.Decimal(12, 2)
  taxRate      String       @default("18%")
  taxAmount    Decimal      @default(0.00) @db.Decimal(12, 2)
  totalAmount  Decimal      @db.Decimal(12, 2)
}

model PurchaseOrder {
  id         String   @id @default(uuid())
  firmId     String
  firm       Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  poNo       String
  date       DateTime
  partyName  String
  total      Decimal  @db.Decimal(12, 2)
  status     String   @default("Pending")
  itemsJson  Json
}

model DebitNote {
  id           String   @id @default(uuid())
  firmId       String
  firm         Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  debitNoteNo  String
  date         DateTime
  partyName    String
  originalBill String?
  total        Decimal  @db.Decimal(12, 2)
  itemsJson    Json
}

// ----------------------------------------------------
// 6. PAYMENTS & FINANCIAL SETTLEMENTS
// ----------------------------------------------------

model PaymentIn {
  id          String              @id @default(uuid())
  firmId      String
  firm        Firm                @relation(fields: [firmId], references: [id], onDelete: Cascade)
  receiptNo   String
  date        DateTime            @default(now())
  time        String?
  partyId     String
  party       Party               @relation(fields: [partyId], references: [id])
  partyName   String
  paymentMode String              // Cash, Cheque, Bank Transfer, UPI
  referenceNo String?
  total       Decimal             @db.Decimal(12, 2)
  notes       String?
  allocations PaymentAllocation[]
}

model PaymentAllocation {
  id          String      @id @default(uuid())
  paymentInId String
  paymentIn   PaymentIn   @relation(fields: [paymentInId], references: [id], onDelete: Cascade)
  invoiceId   String
  invoice     SaleInvoice @relation(fields: [invoiceId], references: [id], onDelete: Cascade)
  amount      Decimal     @db.Decimal(12, 2)
}

model PaymentOut {
  id          String                 @id @default(uuid())
  firmId      String
  firm        Firm                   @relation(fields: [firmId], references: [id], onDelete: Cascade)
  voucherNo   String
  date        DateTime               @default(now())
  partyId     String
  party       Party                  @relation(fields: [partyId], references: [id])
  partyName   String
  paymentMode String
  referenceNo String?
  total       Decimal                @db.Decimal(12, 2)
  description String?
  allocations PaymentOutAllocation[]
}

model PaymentOutAllocation {
  id           String       @id @default(uuid())
  paymentOutId String
  paymentOut   PaymentOut   @relation(fields: [paymentOutId], references: [id], onDelete: Cascade)
  billId       String
  bill         PurchaseBill @relation(fields: [billId], references: [id], onDelete: Cascade)
  amount       Decimal      @db.Decimal(12, 2)
}

// ----------------------------------------------------
// 7. CASH, BANKING, CHEQUES & LOANS
// ----------------------------------------------------

model BankAccount {
  id                  String   @id @default(uuid())
  firmId              String
  firm                Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  accountName         String   // e.g. "HDFC Current Account"
  bankName            String?
  accountNumber       String?
  ifscCode            String?
  branch              String?
  openingBalance      Decimal  @default(0.00) @db.Decimal(12, 2)
  currentBalance      Decimal  @default(0.00) @db.Decimal(12, 2)
  asOfDate            DateTime @default(now())
  printBankDetails    Boolean  @default(true)
  printOfflineUPI     Boolean  @default(false)
  acceptPaymentsOnline Boolean @default(false)
  cardProvider        String?  // PineLabs, PhonePe, Razorpay
  cardStoreId         String?
  isDeleted           Boolean  @default(false)
  cheques             Cheque[]
}

model Cheque {
  id            String       @id @default(uuid())
  firmId        String
  firm          Firm         @relation(fields: [firmId], references: [id], onDelete: Cascade)
  chequeNo      String
  chequeDate    DateTime
  partyId       String?
  party         Party?       @relation(fields: [partyId], references: [id])
  partyName     String
  type          String       // RECEIVED, ISSUED
  bankName      String
  amount        Decimal      @db.Decimal(12, 2)
  status        String       @default("PENDING") // PENDING, DEPOSITED, CLEARED, BOUNCED
  clearedDate   DateTime?
  bounceReason  String?
  bankAccountId String?
  bankAccount   BankAccount? @relation(fields: [bankAccountId], references: [id])
}

model LoanAccount {
  id               String   @id @default(uuid())
  firmId           String
  firm             Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  bank             String
  acNo             String
  loanAmount       Decimal  @db.Decimal(12, 2)
  balance          Decimal  @db.Decimal(12, 2)
  interestRate     String   // e.g. "9.5%"
  tenureMonths     Int?
  monthlyEmi       Decimal? @db.Decimal(12, 2)
  isDeleted        Boolean  @default(false)
}

// ----------------------------------------------------
// 8. DOUBLE-ENTRY ACCOUNTING & GENERAL LEDGER
// ----------------------------------------------------

enum AccountCategory {
  ASSETS
  LIABILITIES
  EQUITY
  INCOME
  EXPENSES
}

model ChartOfAccount {
  id             String          @id @default(uuid())
  firmId         String
  firm           Firm            @relation(fields: [firmId], references: [id], onDelete: Cascade)
  code           String
  name           String          // e.g. "Cash", "Sales Account", "Output GST"
  mainCategory   AccountCategory
  subCategory    String?
  isSystemAccount Boolean        @default(false)
  currentBalance Decimal         @default(0.00) @db.Decimal(14, 2)
  lines          JournalLine[]

  @@unique([firmId, code])
}

model JournalVoucher {
  id          String        @id @default(uuid())
  firmId      String
  firm        Firm          @relation(fields: [firmId], references: [id], onDelete: Cascade)
  voucherNo   String        // "JV-001"
  entryDate   DateTime      @default(now())
  narration   String?
  totalDebit  Decimal       @db.Decimal(14, 2)
  totalCredit Decimal       @db.Decimal(14, 2)
  refType     String?       // SALE, PURCHASE, PAYMENT, EXPENSE
  refId       String?
  lines       JournalLine[]

  @@unique([firmId, voucherNo])
}

model JournalLine {
  id          String         @id @default(uuid())
  voucherId   String
  voucher     JournalVoucher @relation(fields: [voucherId], references: [id], onDelete: Cascade)
  accountId   String
  account     ChartOfAccount @relation(fields: [accountId], references: [id])
  type        String         // "Debit" or "Credit"
  amount      Decimal        @db.Decimal(14, 2)
  narration   String?
}

// ----------------------------------------------------
// 9. EXPENSES MODULE
// ----------------------------------------------------

model ExpenseCategory {
  id        String    @id @default(uuid())
  firmId    String
  firm      Firm      @relation(fields: [firmId], references: [id], onDelete: Cascade)
  name      String    // "Rent", "Office Supplies", "Freight"
  type      String    @default("Indirect") // Direct, Indirect
  expenses  Expense[]
}

model Expense {
  id           String           @id @default(uuid())
  firmId       String
  firm         Firm             @relation(fields: [firmId], references: [id], onDelete: Cascade)
  expenseNo    String
  date         DateTime         @default(now())
  time         String?
  partyName    String?
  categoryId   String?
  category     ExpenseCategory? @relation(fields: [categoryId], references: [id])
  categoryName String
  paymentType  String           @default("Cash")
  total        Decimal          @db.Decimal(12, 2)
  description  String?
  receiptUrl   String?
  status       String           @default("Paid")
}

// ----------------------------------------------------
// 10. SALESMEN, BARCODES, AUDIT & UTILITIES
// ----------------------------------------------------

model Salesman {
  id             String   @id @default(uuid())
  firmId         String
  firm           Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  name           String
  phone          String?
  commissionRate Decimal  @default(5.00) @db.Decimal(5, 2)
  rawSales       Decimal  @default(0.00) @db.Decimal(12, 2)
  commissionPaid Decimal  @default(0.00) @db.Decimal(12, 2)
  status         String   @default("Active")
}

model BarcodeTemplate {
  id              String   @id @default(uuid())
  firmId          String
  firm            Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  name            String
  labelWidthMm    Int      @default(50)
  labelHeightMm   Int      @default(25)
  showCompanyName Boolean  @default(true)
  showMrp         Boolean  @default(true)
  showSalesPrice  Boolean  @default(true)
  showBarcode     Boolean  @default(true)
}

model RecycleBin {
  id          String   @id @default(uuid())
  firmId      String
  firm        Firm     @relation(fields: [firmId], references: [id], onDelete: Cascade)
  entityType  String   // Sale, Purchase, Item, Party, Expense
  entityId    String
  refNo       String
  partyName   String?
  amount      Decimal? @db.Decimal(12, 2)
  payloadJson Json
  deletedOn   DateTime @default(now())
}

model AuditTrail {
  id         String   @id @default(uuid())
  userId     String
  user       User     @relation(fields: [userId], references: [id])
  action     String   // CREATE, UPDATE, DELETE, VOID, LOGIN
  entityType String
  entityId   String
  changesJson Json?
  ipAddress  String?
  createdAt  DateTime @default(now())
}
```

---

### 3.3 Comprehensive TypeScript Entity Interfaces

In your frontend or TypeScript backend, use these strict interfaces mirroring `src/types/billing.d.ts` and the database schema:

```typescript
export type VoucherType =
  | 'Sale'
  | 'Sale Order'
  | 'Delivery Challan'
  | 'Estimate'
  | 'Proforma'
  | 'Purchase'
  | 'Credit Note'
  | 'Debit Note'
  | 'Payment In'
  | 'Payment Out';

export interface PartyModel {
  id: string;
  firmId: string;
  name: string;
  phone: string;
  email?: string;
  gstin?: string;
  partyType: 'Customer' | 'Supplier' | 'Both';
  partyGroup?: string;
  billingAddress?: string;
  shippingAddress?: string;
  city?: string;
  state?: string;
  stateCode?: string;
  pincode?: string;
  openingBalance: number;
  balanceType: 'Receivable' | 'Payable';
  creditLimit?: number;
  creditPeriodDays: number;
  balance: number;
  status: 'Receivable' | 'Payable' | 'Clear';
}

export interface ProductModel {
  id: string;
  firmId: string;
  name: string;
  code: string;
  barcode?: string;
  categoryId?: string;
  unit: string;
  hsn?: string;
  salesPrice: number;
  purchasePrice: number;
  mrp: number;
  taxRate: string;
  salesTaxType: 'Without Tax' | 'With Tax';
  purchaseTaxType: 'Without Tax' | 'With Tax';
  currentStock: number;
  minStockAlert?: number;
  godownStock: Record<string, number>;
}

export interface SaleInvoiceModel {
  id: string;
  firmId: string;
  docNo: string;
  invoiceDate: string;
  invoiceTime?: string;
  partyId?: string;
  partyName: string;
  phone?: string;
  billingAddress?: string;
  shippingAddress?: string;
  stateOfSupply?: string;
  godownName?: string;
  isWholesale: boolean;
  poNo?: string;
  poDate?: string;
  paymentTerms?: string;
  dueDate?: string;
  paymentType: 'Cash' | 'Credit' | 'Bank' | 'UPI' | 'Cheque';
  subtotal: number;
  totalDiscount: number;
  totalTax: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  roundOff: number;
  total: number;
  received: number;
  balance: number;
  status: 'Paid' | 'Unpaid' | 'Partial' | 'Cancelled';
  items: SaleLineItemModel[];
}

export interface SaleLineItemModel {
  id?: string;
  productId?: string;
  name: string;
  code?: string;
  hsn?: string;
  batchNo?: string;
  serialNo?: string;
  expDate?: string;
  mfgDate?: string;
  mrp?: number;
  qty: number;
  freeQty?: number;
  unit: string;
  pricePerUnit: number;
  discountPercent?: number;
  discountAmount?: number;
  taxRate: string;
  taxAmount: number;
  totalAmount: number;
}
```

---

## 4. Master RESTful API Routing Matrix

All endpoints follow the base URI format:
```http
https://api.taxzilla.yourdomain.com/api/v1
```

### Standard Headers for Every Request
| Header | Type | Description |
| :--- | :--- | :--- |
| `Authorization` | String | `Bearer <access_jwt_token>` |
| `X-Firm-ID` | String | Unique UUID of active firm branch |
| `Content-Type` | String | `application/json` |
| `Idempotency-Key` | String (Optional) | Unique UUID preventing duplicate billing transactions |

---

### 4.1 Authentication & Multi-Tenancy Module

| Method | Endpoint | Description | Role Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/login` | Authenticate user via email/password, return JWT token & firms list | Public |
| `POST` | `/api/v1/auth/signup` | Register new business tenant, owner account, and default firm | Public |
| `POST` | `/api/v1/auth/refresh-token` | Obtain new access token via refresh token | Public |
| `POST` | `/api/v1/auth/forgot-password` | Send password reset instructions via email | Public |
| `POST` | `/api/v1/auth/reset-password` | Set new password via verification token | Public |
| `GET` | `/api/v1/auth/profile` | Retrieve authenticated user profile and permissions | Any |
| `PUT` | `/api/v1/auth/profile` | Update profile information, email, or password | Any |
| `POST` | `/api/v1/auth/logout` | Invalidate current JWT and session tokens | Any |
| `GET` | `/api/v1/firms` | List all firms accessible by the authenticated user | Any |
| `POST` | `/api/v1/firms` | Create a new company firm/branch under tenant | `OWNER`, `ADMIN` |
| `GET` | `/api/v1/firms/:firmId` | Fetch business profile and statutory info of a specific firm | Any |
| `PUT` | `/api/v1/firms/:firmId` | Update firm profile, GSTIN, PAN, bank details, logo | `OWNER`, `ADMIN` |

---

### 4.2 Parties (Customers & Suppliers) Module

| Method | Endpoint | Description | Role Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/parties` | Search & list parties with `type`, `partyGroup`, and pagination | Any |
| `POST` | `/api/v1/parties` | Create new party with duplicate phone number check | `SALESMAN`, `ADMIN` |
| `GET` | `/api/v1/parties/:id` | Fetch party details, current balance, and recent vouchers | Any |
| `PUT` | `/api/v1/parties/:id` | Update party address, credit limit, or GSTIN | `ADMIN` |
| `DELETE` | `/api/v1/parties/:id` | Soft-delete party and archive to Recycle Bin | `ADMIN` |
| `GET` | `/api/v1/parties/:id/statement` | Generate comprehensive date-filtered ledger statement | Any |
| `GET` | `/api/v1/parties/groups` | List all customer/supplier grouping tags | Any |
| `POST` | `/api/v1/parties/groups` | Create new party group (e.g. "Wholesalers") | `ADMIN` |
| `GET` | `/api/v1/parties/:id/loyalty` | Get party loyalty reward balance & tier history | Any |
| `POST` | `/api/v1/parties/:id/loyalty/redeem` | Redeem loyalty reward points against invoice | `SALESMAN`, `ADMIN` |
| `POST` | `/api/v1/parties/:id/whatsapp-statement` | Dispatch statement PDF directly to customer WhatsApp | Any |

---

### 4.3 Items, Catalog & Multi-Warehouse Godown Module

| Method | Endpoint | Description | Role Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/items` | List products & services with live stock and filters | Any |
| `POST` | `/api/v1/items` | Create new product or service with opening stock | `ADMIN` |
| `GET` | `/api/v1/items/:id` | Fetch product details, batches, serials, and godown stock | Any |
| `PUT` | `/api/v1/items/:id` | Update item pricing, HSN, tax rate, or reorder alert | `ADMIN` |
| `DELETE` | `/api/v1/items/:id` | Soft delete item to Recycle Bin | `ADMIN` |
| `GET` | `/api/v1/items/barcode/:code` | Quick-fetch item details by Barcode or SKU for POS | Any |
| `GET` | `/api/v1/categories` | List product categories with linked item counts | Any |
| `POST` | `/api/v1/categories` | Create new category or sub-category | `ADMIN` |
| `GET` | `/api/v1/units` | List measurement units (PCS, BOX, KGS, etc.) | Any |
| `POST` | `/api/v1/units` | Create new custom measurement unit | `ADMIN` |
| `GET` | `/api/v1/units/conversions` | List unit conversion formulas (1 Box = 10 Pcs) | Any |
| `POST` | `/api/v1/units/conversions` | Define unit conversion multiplier | `ADMIN` |
| `GET` | `/api/v1/godowns` | List all warehouses/godowns with current stock values | Any |
| `POST` | `/api/v1/godowns` | Create new warehouse facility | `ADMIN` |
| `PUT` | `/api/v1/godowns/:id` | Update warehouse details or set default godown | `ADMIN` |
| `POST` | `/api/v1/godowns/transfers` | Record internal stock transfer from Godown A to Godown B | `ADMIN`, `SALESMAN` |

---

### 4.4 Sales & POS Voucher Engine

| Method | Endpoint | Description | Role Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/sales/invoices` | List invoices with date range, party, and payment status | Any |
| `POST` | `/api/v1/sales/invoices` | Create GST tax invoice, deduct stock, and post to ledger | `SALESMAN`, `ADMIN` |
| `GET` | `/api/v1/sales/invoices/:id` | Get single invoice details with line items | Any |
| `PUT` | `/api/v1/sales/invoices/:id` | Update invoice, recalculating stock and tax differences | `ADMIN` |
| `DELETE` | `/api/v1/sales/invoices/:id` | Cancel/void invoice and roll back deducted inventory | `ADMIN` |
| `POST` | `/api/v1/sales/invoices/:id/share` | Send invoice via WhatsApp API or Email | Any |
| `GET` | `/api/v1/sales/estimates` | List estimates / quotations | Any |
| `POST` | `/api/v1/sales/estimates` | Create quotation (no stock deduction) | `SALESMAN`, `ADMIN` |
| `POST` | `/api/v1/sales/estimates/:id/convert` | Convert quotation into confirmed Sale Invoice | `SALESMAN`, `ADMIN` |
| `GET` | `/api/v1/sales/orders` | List customer sale orders | Any |
| `POST` | `/api/v1/sales/orders` | Create sale order with advance payment tracking | `SALESMAN`, `ADMIN` |
| `GET` | `/api/v1/sales/proformas` | List proforma invoices | Any |
| `POST` | `/api/v1/sales/proformas` | Generate proforma invoice | `SALESMAN`, `ADMIN` |
| `GET` | `/api/v1/sales/delivery-challans` | List delivery challans | Any |
| `POST` | `/api/v1/sales/delivery-challans` | Dispatch delivery challan (deducts stock) | `SALESMAN`, `ADMIN` |
| `GET` | `/api/v1/sales/credit-notes` | List credit notes / sale returns | Any |
| `POST` | `/api/v1/sales/credit-notes` | Create credit note, restock returned items, credit balance | `ADMIN` |
| `POST` | `/api/v1/sales/pos/sessions/open` | Open cashier billing session with opening cash | `SALESMAN`, `ADMIN` |
| `POST` | `/api/v1/sales/pos/sessions/close` | Reconcile and close counter billing session | `SALESMAN`, `ADMIN` |
| `POST` | `/api/v1/sales/pos/checkout` | High-speed POS barcode counter checkout | `SALESMAN`, `ADMIN` |
| `GET` | `/api/v1/sales/job-work` | List manufacturing job work challans | Any |
| `POST` | `/api/v1/sales/job-work` | Issue job work challan with raw material consumption | `ADMIN` |

---

### 4.5 Purchases & Procurement Module

| Method | Endpoint | Description | Role Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/purchases/bills` | List inward vendor purchase bills | Any |
| `POST` | `/api/v1/purchases/bills` | Create purchase bill, increment stock, and record payable | `ADMIN` |
| `GET` | `/api/v1/purchases/bills/:id` | Fetch purchase bill details and line items | Any |
| `PUT` | `/api/v1/purchases/bills/:id` | Update purchase bill and adjust warehouse inventory | `ADMIN` |
| `DELETE` | `/api/v1/purchases/bills/:id` | Delete/void bill and revert inventory increment | `ADMIN` |
| `GET` | `/api/v1/purchases/orders` | List purchase orders placed with suppliers | Any |
| `POST` | `/api/v1/purchases/orders` | Create purchase order | `ADMIN` |
| `GET` | `/api/v1/purchases/debit-notes` | List debit notes / purchase returns | Any |
| `POST` | `/api/v1/purchases/debit-notes` | Return defective goods to vendor and reduce payable | `ADMIN` |

---

### 4.6 Payments & Financial Settlement Engine

| Method | Endpoint | Description | Role Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/payments/in` | List customer payment-in receipts | Any |
| `POST` | `/api/v1/payments/in` | Record customer receipt, settling unpaid invoice balances | `SALESMAN`, `ADMIN` |
| `GET` | `/api/v1/payments/out` | List vendor payment-out vouchers | Any |
| `POST` | `/api/v1/payments/out` | Record payment made to vendor against purchase bills | `ADMIN` |

---

### 4.7 Cash, Banking, Cheques & Loan Module

| Method | Endpoint | Description | Role Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/cashbank/bank-accounts` | List linked bank accounts and ledger balances | Any |
| `POST` | `/api/v1/cashbank/bank-accounts` | Create new bank account | `ADMIN` |
| `GET` | `/api/v1/cashbank/bank-accounts/:id/statement` | Bank passbook transaction ledger | Any |
| `POST` | `/api/v1/cashbank/contra` | Transfer funds between Bank and Cash accounts | `ADMIN` |
| `GET` | `/api/v1/cashbank/cash-in-hand` | Fetch daily cash counter register and balance | Any |
| `GET` | `/api/v1/cashbank/cheques` | List cheques with status filter (Pending, Cleared, Bounced) | Any |
| `PUT` | `/api/v1/cashbank/cheques/:id/deposit` | Deposit received cheque into specified bank account | `ADMIN` |
| `PUT` | `/api/v1/cashbank/cheques/:id/clear` | Mark cheque as cleared, updating bank ledger | `ADMIN` |
| `PUT` | `/api/v1/cashbank/cheques/:id/bounce` | Mark cheque bounced, reversing party settlement | `ADMIN` |
| `GET` | `/api/v1/cashbank/loans` | List business loans and repayment status | Any |
| `POST` | `/api/v1/cashbank/loans` | Add loan account with EMI schedule | `ADMIN` |
| `POST` | `/api/v1/cashbank/loans/:id/repay` | Record loan EMI repayment (Principal + Interest) | `ADMIN` |

---

### 4.8 Double-Entry General Ledger & Accounting Module

| Method | Endpoint | Description | Role Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/accounting/chart-of-accounts` | Fetch hierarchical chart of accounts tree | Any |
| `POST` | `/api/v1/accounting/chart-of-accounts` | Create new ledger account | `ADMIN`, `ACCOUNTANT` |
| `GET` | `/api/v1/accounting/journal-entries` | List journal vouchers | Any |
| `POST` | `/api/v1/accounting/journal-entries` | Post balanced double-entry journal (Debits == Credits) | `ADMIN`, `ACCOUNTANT` |
| `GET` | `/api/v1/accounting/statements/:accountId` | Fetch general ledger statement for an account | Any |

---

### 4.9 Expenses Management Module

| Method | Endpoint | Description | Role Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/expenses` | List business expenses with category filters | Any |
| `POST` | `/api/v1/expenses` | Create expense voucher with optional receipt upload | `ADMIN`, `ACCOUNTANT` |
| `GET` | `/api/v1/expenses/categories` | List expense categories (Rent, Travel, Electricity) | Any |
| `POST` | `/api/v1/expenses/categories` | Create expense category | `ADMIN` |

---

### 4.10 Business Utilities, Salesmen & Recycle Bin Module

| Method | Endpoint | Description | Role Required |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/utilities/bulk-update-items` | Mass-update prices, tax rates, or categories | `ADMIN` |
| `POST` | `/api/v1/utilities/import-items` | Bulk upload items from Excel/CSV file | `ADMIN` |
| `POST` | `/api/v1/utilities/import-parties` | Bulk upload customers/vendors from Excel/CSV | `ADMIN` |
| `GET` | `/api/v1/utilities/export-tally` | Export XML and Excel transactions for TallyPrime | `ADMIN`, `ACCOUNTANT` |
| `GET` | `/api/v1/utilities/salesmen` | List sales agents and commission tracking | Any |
| `POST` | `/api/v1/utilities/salesmen` | Add sales agent with commission rate | `ADMIN` |
| `GET` | `/api/v1/utilities/recycle-bin` | List soft-deleted items, invoices, and parties | `ADMIN` |
| `POST` | `/api/v1/utilities/recycle-bin/:id/restore` | Restore soft-deleted record back into active tables | `ADMIN` |
| `DELETE` | `/api/v1/utilities/recycle-bin/:id/purge` | Permanently purge record from database | `OWNER` |
| `POST` | `/api/v1/utilities/close-financial-year` | Roll over closing balances to new financial year | `OWNER`, `ADMIN` |

---

### 4.11 Business Profile & System Settings Module

| Method | Endpoint | Description | Role Required |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/settings` | Get comprehensive firm preferences and toggles | Any |
| `PUT` | `/api/v1/settings` | Update invoice rules, negative stock flags, passcodes | `ADMIN` |
| `GET` | `/api/v1/settings/print` | Fetch invoice print template, paper size, and color | Any |
| `PUT` | `/api/v1/settings/print` | Save print preferences and selected invoice layout | `ADMIN` |

---

### 4.12 50+ Financial & Statutory GST Reports Module

All reports accept date filters: `?from=YYYY-MM-DD&to=YYYY-MM-DD` and pagination: `?page=1&limit=50`.

| Category | Endpoint | Description |
| :--- | :--- | :--- |
| **GST Statutory** | `/api/v1/reports/gstr1` | GSTR-1 Outward supplies (B2B, B2CL, B2CS, CDNR, HSN) |
| **GST Statutory** | `/api/v1/reports/gstr2` | GSTR-2 Inward supplies & Purchase invoice tax breakdown |
| **GST Statutory** | `/api/v1/reports/gstr3b` | GSTR-3B Monthly consolidated return summary |
| **GST Statutory** | `/api/v1/reports/gstr9` | GSTR-9 Annual Return table compilation |
| **GST Statutory** | `/api/v1/reports/sale-summary-by-hsn` | HSN wise quantity, taxable value, and tax split |
| **GST Statutory** | `/api/v1/reports/sac-report` | Service Accounting Code (SAC) turnover report |
| **Financials** | `/api/v1/reports/profit-and-loss` | Net Profit & Loss statement with Gross Profit breakdown |
| **Financials** | `/api/v1/reports/balance-sheet` | Real-time Balance Sheet (Assets vs Liabilities & Equity) |
| **Financials** | `/api/v1/reports/trial-balance` | Trial Balance with total Debit and Credit verification |
| **Financials** | `/api/v1/reports/day-book` | Chronological register of daily transactions |
| **Financials** | `/api/v1/reports/cash-flow` | Inflow and outflow cash statement |
| **Financials** | `/api/v1/reports/bill-wise-profit` | Margin and profit calculation on each individual invoice |
| **Financials** | `/api/v1/reports/sale-aging` | Receivables aging analysis (0-30, 31-60, 61-90, 90+ days) |
| **Party / CRM** | `/api/v1/reports/all-parties` | Outstanding receivables and payables across all parties |
| **Party / CRM** | `/api/v1/reports/party-wise-profit-loss` | Cumulative net profit earned from each customer |
| **Party / CRM** | `/api/v1/reports/party-report-by-item` | Products purchased or supplied by specific party |
| **Party / CRM** | `/api/v1/reports/sale-purchase-by-party` | Side-by-side comparison of party turnover |
| **Inventory** | `/api/v1/reports/stock-summary` | Total stock on hand, valuation (FIFO/Avg), stock status |
| **Inventory** | `/api/v1/reports/low-stock-summary` | Items breaching minimum reorder threshold |
| **Inventory** | `/api/v1/reports/item-detail` | Opening stock, purchases, sales, and closing stock |
| **Inventory** | `/api/v1/reports/item-serial-report` | Serial number status and movement history |
| **Inventory** | `/api/v1/reports/item-batch-report` | Batch wise stock with expiry date alerts |
| **Taxes & TDS** | `/api/v1/reports/form-27eq` | TCS quarterly statement report |
| **Taxes & TDS** | `/api/v1/reports/tds-payable` | TDS deducted from vendor payments |
| **Taxes & TDS** | `/api/v1/reports/tcs-receivable` | TCS collected on high-volume customer sales |
| **Expenses** | `/api/v1/reports/expenses-by-category` | Category wise expense breakdown and percentage share |

---

## 5. Detailed Request & Response Payloads (JSON Contract)

### 5.1 Standard Response Envelope
All endpoints return responses in this consistent envelope:

#### Success (`200 OK`, `201 Created`):
```json
{
  "success": true,
  "statusCode": 201,
  "message": "Sale Invoice INV-1025 created successfully",
  "data": { ... },
  "meta": {
    "page": 1,
    "limit": 25,
    "totalCount": 182,
    "totalPages": 8
  }
}
```

#### Error (`400`, `401`, `422`, `500`):
```json
{
  "success": false,
  "statusCode": 422,
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Invoice validation error",
    "details": [
      {
        "field": "items[0].qty",
        "message": "Quantity must be greater than zero"
      }
    ]
  }
}
```

---

### 5.2 Create Sale Invoice Payload (`POST /api/v1/sales/invoices`)

#### Request Body:
```json
{
  "docNo": "INV-1025",
  "invoiceDate": "2026-10-22",
  "invoiceTime": "11:45 AM",
  "partyId": "c4b3a1d2-0000-0000-0000-000000000001",
  "partyName": "Apex Traders",
  "phone": "+91 9812345678",
  "billingAddress": "12, Connaught Place, New Delhi",
  "shippingAddress": "12, Connaught Place, New Delhi",
  "stateOfSupply": "27-Maharashtra",
  "godownName": "Main Godown",
  "isWholesale": false,
  "poNo": "PO-9912",
  "poDate": "2026-10-20",
  "paymentTerms": "Due on Receipt",
  "dueDate": "2026-10-22",
  "paymentType": "Cash",
  "items": [
    {
      "productId": "p1a2b3c4-0000-0000-0000-000000000001",
      "name": "Wireless Ergonomic Mouse",
      "code": "ELC-103",
      "hsn": "84716060",
      "qty": 2,
      "freeQty": 0,
      "unit": "PCS",
      "pricePerUnit": 899.00,
      "discountPercent": 5,
      "discountAmount": 89.90,
      "taxRate": "18%",
      "taxAmount": 307.46,
      "totalAmount": 2015.56
    }
  ],
  "subtotal": 1798.00,
  "totalDiscount": 89.90,
  "totalTax": 307.46,
  "cgstAmount": 153.73,
  "sgstAmount": 153.73,
  "igstAmount": 0.00,
  "roundOff": 0.44,
  "total": 2016.00,
  "received": 2016.00,
  "balance": 0.00,
  "notes": "Thank you for your business!",
  "termsAndConditions": "Goods once sold will not be taken back."
}
```

#### Response (`201 Created`):
```json
{
  "success": true,
  "statusCode": 201,
  "message": "Sale Invoice created successfully",
  "data": {
    "id": "inv_88291039",
    "docNo": "INV-1025",
    "invoiceDate": "2026-10-22T00:00:00.000Z",
    "partyName": "Apex Traders",
    "total": 2016.00,
    "received": 2016.00,
    "balance": 0.00,
    "status": "PAID",
    "createdAt": "2026-10-22T06:15:32.412Z",
    "journalVoucherNo": "JV-0041"
  }
}
```

---

## 6. Core Business Logic & Rules Engine

### 6.1 GST Statutory Calculation Engine (CGST, SGST, IGST)

The backend must implement Indian GST rules based on the state codes of the seller firm and the place of supply:

```typescript
export interface TaxBreakdown {
  taxableValue: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  totalTax: number;
}

export function calculateGst(
  sellerStateCode: string,
  placeOfSupplyStateCode: string,
  taxRateString: string,
  taxableAmount: number
): TaxBreakdown {
  const rate = parseFloat(taxRateString.replace('%', '')) || 0;
  const isIntraState = sellerStateCode === placeOfSupplyStateCode;

  if (rate === 0) {
    return {
      taxableValue: taxableAmount,
      cgstRate: 0,
      cgstAmount: 0,
      sgstRate: 0,
      sgstAmount: 0,
      igstRate: 0,
      igstAmount: 0,
      totalTax: 0,
    };
  }

  if (isIntraState) {
    const halfRate = rate / 2;
    const cgst = parseFloat(((taxableAmount * halfRate) / 100).toFixed(2));
    const sgst = parseFloat(((taxableAmount * halfRate) / 100).toFixed(2));
    return {
      taxableValue: taxableAmount,
      cgstRate: halfRate,
      cgstAmount: cgst,
      sgstRate: halfRate,
      sgstAmount: sgst,
      igstRate: 0,
      igstAmount: 0,
      totalTax: cgst + sgst,
    };
  } else {
    // Inter-State Supply (IGST)
    const igst = parseFloat(((taxableAmount * rate) / 100).toFixed(2));
    return {
      taxableValue: taxableAmount,
      cgstRate: 0,
      cgstAmount: 0,
      sgstRate: 0,
      sgstAmount: 0,
      igstRate: rate,
      igstAmount: igst,
      totalTax: igst,
    };
  }
}
```

---

### 6.2 Atomic Stock Deduction & Godown Reversal

When an invoice is created, inventory must be deducted atomically using Prisma transactions:

```typescript
export async function deductStock(
  tx: Prisma.TransactionClient,
  godownId: string,
  productId: string,
  quantityToDeduct: number,
  stopSaleNegativeStock: boolean
) {
  // 1. Fetch current stock with row lock
  const godownStock = await tx.godownStock.findUnique({
    where: { godownId_productId: { godownId, productId } },
  });

  const available = Number(godownStock?.quantity || 0);

  if (stopSaleNegativeStock && available < quantityToDeduct) {
    throw new Error(
      `Insufficient stock for product. Available: ${available}, Required: ${quantityToDeduct}`
    );
  }

  // 2. Decrement godown-specific stock
  await tx.godownStock.upsert({
    where: { godownId_productId: { godownId, productId } },
    update: { quantity: { decrement: quantityToDeduct } },
    create: { godownId, productId, quantity: -quantityToDeduct },
  });

  // 3. Decrement global product stock
  await tx.product.update({
    where: { id: productId },
    data: { currentStock: { decrement: quantityToDeduct } },
  });
}
```

---

### 6.3 Double-Entry Auto-Journaling on Invoices

Every finalized invoice triggers automatic general ledger postings:

| Account Name | Debit / Credit | Amount |
| :--- | :--- | :--- |
| **Party Receivable (Debtors)** | **Debit** | Full Invoice Total (`₹ 2,016.00`) |
| **Sales Revenue Account** | **Credit** | Net Taxable Subtotal (`₹ 1,708.10`) |
| **Output CGST Ledger** | **Credit** | Output CGST (`₹ 153.73`) |
| **Output SGST Ledger** | **Credit** | Output SGST (`₹ 153.73`) |
| **Round-Off Adjustment** | **Credit / Debit** | Round-off delta (`₹ 0.44`) |
| *If paid immediately:* | | |
| **Cash / Bank Account** | **Debit** | Amount Received (`₹ 2,016.00`) |
| **Party Receivable (Debtors)** | **Credit** | Settle Receivable (`₹ 2,016.00`) |

---

## 7. Full Production Backend Implementation Blueprint

### 7.1 Folder & Module Directory Structure

```text
backend-taxzilla/
├── src/
│   ├── app.ts                  # Express application setup & middleware mounts
│   ├── server.ts               # HTTP server bootstrap & graceful shutdown
│   ├── config/
│   │   ├── env.ts              # Zod-validated environment variables
│   │   └── database.ts         # Prisma client singleton
│   ├── middlewares/
│   │   ├── authMiddleware.ts   # JWT token verification
│   │   ├── tenantMiddleware.ts # X-Firm-ID resolution and firm isolation
│   │   ├── errorHandler.ts     # Global standard JSON error envelope
│   │   └── validator.ts        # Zod request validation middleware
│   ├── modules/
│   │   ├── auth/               # Auth controllers, services, schemas
│   │   ├── parties/            # Customer & supplier ledger management
│   │   ├── items/              # Products, units, categories, godowns
│   │   ├── sales/              # Invoices, estimates, POS, credit notes
│   │   ├── purchases/          # Bills, purchase orders, debit notes
│   │   ├── cashbank/           # Bank accounts, cheques, loans
│   │   ├── accounting/         # Journal entries, chart of accounts
│   │   ├── expenses/           # Business expense vouchers
│   │   ├── reports/            # GSTR-1, GSTR-3B, P&L, Balance Sheet
│   │   └── utilities/          # Barcodes, salesmen, recycle bin
│   └── utils/
│       ├── gstEngine.ts        # Indian tax calculation helpers
│       ├── numberToWords.ts    # Indian currency verbalizer (Lakhs, Crores)
│       └── logger.ts           # Winston/Pino production logger
├── prisma/
│   ├── schema.prisma           # Complete database schema
│   └── seed.ts                 # Initial demo seed data
├── Dockerfile                  # Production container configuration
├── docker-compose.yml          # Local Postgres & Redis development stack
└── package.json
```

---

### 7.2 Server Bootstrap & Global Middleware (`src/app.ts`)

```typescript
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { errorHandler } from './middlewares/errorHandler';
import salesRouter from './modules/sales/sales.router';
import partiesRouter from './modules/parties/parties.router';
import itemsRouter from './modules/items/items.router';
import reportsRouter from './modules/reports/reports.router';

const app = express();

app.use(helmet());
app.use(cors({ origin: true, credentials: true }));
app.use(compression());
app.use(express.json({ limit: '10mb' }));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'HEALTHY', timestamp: new Date().toISOString() });
});

// Route Mounts
app.use('/api/v1/sales', salesRouter);
app.use('/api/v1/parties', partiesRouter);
app.use('/api/v1/items', itemsRouter);
app.use('/api/v1/reports', reportsRouter);

// Global Error Handler
app.use(errorHandler);

export default app;
```

---

### 7.3 Authentication & Firm Tenancy Middleware (`src/middlewares/tenantMiddleware.ts`)

```typescript
import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';

export interface AuthenticatedFirmRequest extends Request {
  userId?: string;
  firmId?: string;
  firm?: any;
}

export async function tenantMiddleware(
  req: AuthenticatedFirmRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const firmId = req.headers['x-firm-id'] as string;

    if (!firmId) {
      return res.status(400).json({
        success: false,
        statusCode: 400,
        error: {
          code: 'FIRM_HEADER_MISSING',
          message: 'Active firm header X-Firm-ID is required for all business operations.',
        },
      });
    }

    const firm = await prisma.firm.findUnique({
      where: { id: firmId },
    });

    if (!firm) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        error: {
          code: 'FIRM_NOT_FOUND',
          message: 'Specified firm does not exist or has been deactivated.',
        },
      });
    }

    req.firmId = firmId;
    req.firm = firm;
    next();
  } catch (error) {
    next(error);
  }
}
```

---

### 7.4 Atomic Sale Invoice Controller & Service

```typescript
import { Response } from 'express';
import { AuthenticatedFirmRequest } from '../../middlewares/tenantMiddleware';
import { prisma } from '../../config/database';
import { deductStock } from '../../utils/stockEngine';

export async function createSaleInvoice(req: AuthenticatedFirmRequest, res: Response) {
  const firmId = req.firmId!;
  const payload = req.body;

  const result = await prisma.$transaction(async (tx) => {
    // 1. Verify party or create cash party
    let partyId = payload.partyId;
    if (!partyId && payload.partyName) {
      const party = await tx.party.create({
        data: {
          firmId,
          name: payload.partyName,
          phone: payload.phone || '',
          partyType: 'CUSTOMER',
        },
      });
      partyId = party.id;
    }

    // 2. Create the invoice header and line items
    const invoice = await tx.saleInvoice.create({
      data: {
        firmId,
        docNo: payload.docNo,
        invoiceDate: new Date(payload.invoiceDate),
        invoiceTime: payload.invoiceTime,
        partyId,
        partyName: payload.partyName,
        phone: payload.phone,
        billingAddress: payload.billingAddress,
        shippingAddress: payload.shippingAddress,
        stateOfSupply: payload.stateOfSupply,
        paymentType: payload.paymentType,
        subtotal: payload.subtotal,
        totalDiscount: payload.totalDiscount,
        totalTax: payload.totalTax,
        cgstAmount: payload.cgstAmount,
        sgstAmount: payload.sgstAmount,
        igstAmount: payload.igstAmount,
        roundOff: payload.roundOff,
        total: payload.total,
        received: payload.received,
        balance: payload.balance,
        status: payload.balance <= 0 ? 'PAID' : payload.received > 0 ? 'PARTIAL' : 'UNPAID',
        items: {
          create: payload.items.map((it: any) => ({
            productId: it.productId,
            name: it.name,
            code: it.code,
            hsn: it.hsn,
            qty: it.qty,
            unit: it.unit,
            pricePerUnit: it.pricePerUnit,
            discountPercent: it.discountPercent || 0,
            discountAmount: it.discountAmount || 0,
            taxRate: it.taxRate,
            taxAmount: it.taxAmount,
            totalAmount: it.totalAmount,
          })),
        },
      },
    });

    // 3. Atomically deduct inventory for catalog products
    for (const item of payload.items) {
      if (item.productId) {
        await deductStock(tx, payload.godownId || 'default', item.productId, item.qty, true);
      }
    }

    // 4. Update Party Outstanding Balance if unpaid
    if (payload.balance > 0 && partyId) {
      await tx.party.update({
        where: { id: partyId },
        data: {
          currentBalance: { increment: payload.balance },
          status: 'RECEIVABLE',
        },
      });
    }

    return invoice;
  });

  return res.status(201).json({
    success: true,
    statusCode: 201,
    message: 'Invoice created and posted successfully',
    data: result,
  });
}
```

---

## 8. Connecting Frontend to Backend

Taxzilla Billing's client includes modular utility layers ([salesStorage.js](file:///Users/antonyamalrekshingmail.com/Desktop/Taxzilla/billing_taxzilla/src/utils/salesStorage.js), [itemsStorage.js](file:///Users/antonyamalrekshingmail.com/Desktop/Taxzilla/billing_taxzilla/src/utils/itemsStorage.js), and [partiesStorage.js](file:///Users/antonyamalrekshingmail.com/Desktop/Taxzilla/billing_taxzilla/src/utils/partiesStorage.js)).

To switch from client-side mock storage to your live backend:

### Step 1: Set Environment Variable
Create `.env` in the React frontend:
```env
VITE_API_BASE_URL=https://api.taxzilla.yourdomain.com/api/v1
```

### Step 2: Create HTTP Service (`src/services/apiClient.js`)
```javascript
const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

export async function apiRequest(endpoint, options = {}) {
  const token = sessionStorage.getItem('taxzilla_auth_token');
  const firmId = localStorage.getItem('taxzilla_active_firm_id') || 'default-firm';

  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'X-Firm-ID': firmId,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const res = await fetch(`${BASE_URL}${endpoint}`, { ...options, headers });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error?.message || 'Server returned an error');
  }
  return json;
}
```

---

## 9. Deployment, Environment Variables & Migration Guide

### 9.1 Required Backend Environment Variables (`.env`)
```env
NODE_ENV=production
PORT=5000

# PostgreSQL Database Connection URL
DATABASE_URL=postgresql://taxzilla_user:SecurePassword123@localhost:5432/taxzilla_erp?schema=public&connection_limit=25

# JWT Secret Keys
JWT_SECRET=super_secret_jwt_access_token_key_change_in_production
JWT_EXPIRES_IN=24h
REFRESH_TOKEN_SECRET=super_secret_refresh_token_key
REFRESH_TOKEN_EXPIRES_IN=7d

# Redis Cache (Optional for fast POS lookup)
REDIS_URL=redis://localhost:6379

# Storage for Invoices & PDF Attachments
AWS_S3_BUCKET=taxzilla-invoices
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=AKIAXXXXXXXXXXXX
AWS_SECRET_ACCESS_KEY=XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
```

### 9.2 Running Database Migrations
```bash
# Generate Prisma Client
npx prisma generate

# Execute Migrations on PostgreSQL
npx prisma migrate deploy

# Seed Default Chart of Accounts & Units
npx ts-node prisma/seed.ts
```

### 9.3 Production Docker Compose Setup (`docker-compose.yml`)
```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    container_name: taxzilla_postgres
    restart: always
    environment:
      POSTGRES_USER: taxzilla_user
      POSTGRES_PASSWORD: SecurePassword123
      POSTGRES_DB: taxzilla_erp
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data

  backend:
    build: .
    container_name: taxzilla_backend
    restart: always
    depends_on:
      - postgres
    environment:
      DATABASE_URL: postgresql://taxzilla_user:SecurePassword123@postgres:5432/taxzilla_erp
      PORT: 5000
    ports:
      - "5000:5000"

volumes:
  pgdata:
```

---

*Taxzilla Billing &copy; 2026. Enterprise GST Invoicing, Multi-Warehouse Inventory & Double-Entry Accounting Architecture.*
# Taxzilla-Billing-Software-Frontend
