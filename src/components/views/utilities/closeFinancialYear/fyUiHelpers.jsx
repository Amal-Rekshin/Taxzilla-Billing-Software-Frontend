import React from 'react';
import { downloadReportPdf, tableDocument } from '../../../../documents/documentService';
import { exportReportToExcel } from '../../../../features/reports/utils/reportExport';

export const FY_STATUS_STYLES = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CLOSING_IN_PROGRESS: 'bg-amber-50 text-amber-800 border-amber-200',
  CLOSED: 'bg-slate-100 text-slate-700 border-slate-300',
  ARCHIVED: 'bg-slate-200 text-slate-700 border-slate-300',
  REOPENED: 'bg-purple-50 text-[#753c8d] border-purple-200',
  UPCOMING: 'bg-sky-50 text-sky-700 border-sky-200',
  PENDING_REVIEW: 'bg-amber-50 text-amber-800 border-amber-200',
};

export const FY_STATUS_LABELS = {
  ACTIVE: 'Active',
  CLOSING_IN_PROGRESS: 'Closing Pending / In Progress',
  CLOSED: 'Closed',
  ARCHIVED: 'Archived',
  REOPENED: 'Reopened',
  UPCOMING: 'Upcoming',
  PENDING_REVIEW: 'Pending Review',
};

export function FyStatusBadge({ status }) {
  const cls = FY_STATUS_STYLES[status] || FY_STATUS_STYLES.ACTIVE;
  const label = FY_STATUS_LABELS[status] || status || 'Active';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-bold ${cls}`}>
      {label}
    </span>
  );
}

export function formatMoney(val) {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function triggerBlobDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportFyTablePdf({ title, firmName, periodLabel, columns, rows, footRows = [] }) {
  const doc = tableDocument({
    title,
    description: `${firmName || 'Firm'} • ${periodLabel || ''}`,
    filters: periodLabel ? [{ label: 'Period', value: periodLabel }] : [],
    columns: columns.map((c) => ({ label: c.label, align: c.align || (c.type === 'money' ? 'right' : 'left') })),
    rows: rows.map((r) => columns.map((c) => (c.type === 'money' ? formatMoney(r[c.key]) : String(r[c.key] ?? '—')))),
    footRows: footRows.length > 0 ? footRows : undefined,
  });
  await downloadReportPdf(doc);
}

export async function exportFyTableExcel({ title, fileName, firmName, periodLabel, columns, rows, totals }) {
  await exportReportToExcel({
    title,
    fileName: fileName || `${title.replace(/\s+/g, '_')}`,
    meta: [
      ['Firm', firmName || 'Firm'],
      ['Financial Year Period', periodLabel || ''],
    ],
    columns: columns.map((c) => ({ key: c.key, label: c.label, type: c.type || 'text' })),
    rows,
    totals,
  });
}
