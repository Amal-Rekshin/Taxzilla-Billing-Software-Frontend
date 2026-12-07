import { getCategoryLabel, getEffectiveStatus } from './runbookConstants';

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripMarkdownFormatting(md) {
  return String(md || '')
    .replace(/<[^>]*>?/gm, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

export async function exportRunbookToPdf(runbook) {
  if (!runbook) return null;
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const autoTable = autoTableModule.autoTable || autoTableModule.default;

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4', compress: true });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const status = getEffectiveStatus(runbook);
  const categoryLabel = getCategoryLabel(runbook.category);

  // Header Banner
  pdf.setFillColor(117, 60, 141); // Taxzilla Purple #753C8D
  pdf.rect(0, 0, pageWidth, 64, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(14);
  pdf.setFont('helvetica', 'bold');
  pdf.text('TAXZILLA APPLICATION OPERATIONS RUNBOOK', 36, 28);
  pdf.setFontSize(9);
  pdf.setFont('helvetica', 'normal');
  pdf.text(
    `${runbook.referenceId || 'RB-OPS'}  |  ${categoryLabel}  |  Version v${runbook.versionNumber || 1}  |  Status: ${status}`,
    36,
    46
  );

  // Title
  pdf.setTextColor(15, 23, 42);
  pdf.setFontSize(15);
  pdf.setFont('helvetica', 'bold');
  const titleLines = pdf.splitTextToSize(runbook.title || 'Operational Runbook', pageWidth - 72);
  pdf.text(titleLines, 36, 90);
  let cursorY = 90 + titleLines.length * 18 + 8;

  const metaRows = [
    ['Reference ID', runbook.referenceId || runbook.slug || '-'],
    ['Category', categoryLabel],
    ['Application Module', runbook.applicationModule || '-'],
    ['Document Status', `${status} (v${runbook.versionNumber || 1})`],
    ['Author', `${runbook.authorName || 'Platform Operations'}${runbook.authorRole ? ` (${runbook.authorRole})` : ''}`],
    ['Created Date', runbook.createdAt ? new Date(runbook.createdAt).toLocaleString() : '-'],
    ['Last Updated Date', runbook.updatedAt ? new Date(runbook.updatedAt).toLocaleString() : '-'],
    ['Purpose', runbook.purpose || '-'],
    ['When to Use', runbook.whenToUse || '-'],
    ['Who Can Perform', runbook.whoCanPerform || '-'],
    ['Required Permissions', runbook.requiredPermissions || '-'],
    ['Prerequisites', runbook.prerequisites || '-'],
    ['Step-by-Step Instructions', stripMarkdownFormatting(runbook.bodyMarkdown) || '-'],
    ['Expected Result', runbook.expectedResult || '-'],
    ['Important Warnings', runbook.importantWarnings || '-'],
    ['Common Application Issues', runbook.commonIssues || '-'],
    ['Resolution Instructions', runbook.resolutionSteps || '-'],
    ['Related Application Modules', runbook.relatedModules || '-'],
  ];

  autoTable(pdf, {
    startY: cursorY,
    head: [['Runbook Section', 'Operational Details']],
    body: metaRows,
    margin: { left: 36, right: 36 },
    headStyles: { fillColor: [117, 60, 141], textColor: 255, fontSize: 9, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59], cellPadding: 6, valign: 'top' },
    columnStyles: {
      0: { cellWidth: 135, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: 'auto' },
    },
    theme: 'grid',
  });

  const fileBase = (runbook.referenceId || runbook.slug || 'taxzilla-runbook')
    .replace(/[^a-zA-Z0-9_-]+/g, '-');
  const fileName = `${fileBase}.pdf`;
  pdf.save(fileName);
  return { fileName };
}

export function printRunbookDocument(runbook) {
  if (!runbook || typeof window === 'undefined') return;
  const popup = window.open('', '_blank', 'width=960,height=720');
  if (!popup) {
    window.print();
    return;
  }

  const categoryLabel = getCategoryLabel(runbook.category);
  const status = getEffectiveStatus(runbook);
  const sections = [
    ['Reference ID', runbook.referenceId || runbook.slug || '-'],
    ['Category', categoryLabel],
    ['Application Module', runbook.applicationModule || '-'],
    ['Purpose', runbook.purpose || '-'],
    ['When to Use This Procedure', runbook.whenToUse || '-'],
    ['Who Can Perform This Operation', runbook.whoCanPerform || '-'],
    ['Required Permissions', runbook.requiredPermissions || '-'],
    ['Prerequisites', runbook.prerequisites || '-'],
    ['Step-by-Step Application Instructions', stripMarkdownFormatting(runbook.bodyMarkdown) || '-'],
    ['Expected Result', runbook.expectedResult || '-'],
    ['Important Warnings', runbook.importantWarnings || '-'],
    ['Common Application-Related Issues', runbook.commonIssues || '-'],
    ['Resolution Instructions', runbook.resolutionSteps || '-'],
    ['Related Application Modules', runbook.relatedModules || '-'],
    ['Author', `${runbook.authorName || 'Platform Operations'}${runbook.authorRole ? ` (${runbook.authorRole})` : ''}`],
    ['Created Date', runbook.createdAt ? new Date(runbook.createdAt).toLocaleString() : '-'],
    ['Last Updated Date', runbook.updatedAt ? new Date(runbook.updatedAt).toLocaleString() : '-'],
    ['Document Status', `${status} (Version v${runbook.versionNumber || 1})`],
  ];

  const rowsHtml = sections
    .map(
      ([label, value]) => `
        <tr>
          <th>${escapeHtml(label)}</th>
          <td>${escapeHtml(value).replace(/\n/g, '<br/>')}</td>
        </tr>`
    )
    .join('');

  popup.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>${escapeHtml(runbook.referenceId || '')} - ${escapeHtml(runbook.title || 'Taxzilla Runbook')}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; margin: 28px; }
          .banner { background: #753C8D; color: #fff; padding: 16px 20px; border-radius: 10px; margin-bottom: 18px; }
          .banner small { display: block; opacity: 0.9; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; }
          .banner h1 { margin: 6px 0 0; font-size: 19px; }
          table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
          th, td { border: 1px solid #cbd5e1; padding: 9px 12px; text-align: left; vertical-align: top; line-height: 1.5; }
          th { width: 220px; background: #f8fafc; font-weight: 700; color: #334155; }
          @media print { body { margin: 12px; } }
        </style>
      </head>
      <body>
        <div class="banner">
          <small>Taxzilla Application Operations Knowledge Center &bull; ${escapeHtml(categoryLabel)}</small>
          <h1>${escapeHtml(runbook.title)}</h1>
        </div>
        <table>${rowsHtml}</table>
      </body>
    </html>
  `);
  popup.document.close();
  popup.focus();
  popup.print();
}
