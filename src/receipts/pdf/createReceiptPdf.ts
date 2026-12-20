import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { ROCHA_BRAND } from '../../lib/brand.ts';
import { formatReceiptDate, PAYMENT_STATUS_LABELS, SALE_STATUS_LABELS, validateReceipt } from '../document.ts';
import type { ReceiptDocument } from '../types';

/** Text/vector PDF, with the official logo embedded. No screenshot, HTML, network or storage access. */
export function createReceiptPdf(document: ReceiptDocument, logoPng: string): ArrayBuffer {
  const totals = validateReceipt(document);
  if (!logoPng.startsWith('data:image/png;base64,')) throw new Error('No se pudo incorporar el logo oficial.');
  const { business, sale } = document;
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true, putOnlyUsedFonts: true });
  pdf.setProperties({ title: `Comprobante ${sale.reference} · ${business.name}`, subject: 'Comprobante comercial', author: business.name, creator: 'Joyería Rocha' });
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  const margin = 40;
  const content = width - margin * 2;
  const line = (y: number) => { pdf.setDrawColor(ROCHA_BRAND.accent); pdf.setLineWidth(0.65); pdf.line(margin, y, width - margin, y); };
  const write = (value: string, x: number, y: number, maxWidth: number, size = 10, color: string = ROCHA_BRAND.ink, bold = false, paginate = true) => {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(size); pdf.setTextColor(color);
    const lines = pdf.splitTextToSize(value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''), maxWidth) as string[];
    let cursor = y;
    for (const text of lines) {
      if (paginate && cursor > height - 68) { pdf.addPage(); cursor = 48; }
      pdf.text(text, x, cursor); cursor += size * 1.4;
    }
    return cursor;
  };

  pdf.setFillColor(ROCHA_BRAND.primary); pdf.rect(0, 0, width, 8, 'F');
  pdf.addImage(logoPng, 'PNG', margin, 30, 66, 66, 'rocha-logo', 'FAST');
  const brandX = margin + 84;
  let y = write(business.name, brandX, 48, content - 84, 22, ROCHA_BRAND.primary, true);
  if (business.address) y = write(business.address, brandX, y + 2, content - 84, 10, ROCHA_BRAND.muted);
  if (business.contact) y = write(business.contact, brandX, y + 2, content - 84, 10, ROCHA_BRAND.muted);
  y = Math.max(116, y + 18); line(y);
  y = write('COMPROBANTE COMERCIAL', margin, y + 25, content, 10, ROCHA_BRAND.primary, true);
  y = write(`N.º ${sale.reference}`, margin, y + 7, content, 11, ROCHA_BRAND.ink, true);
  y = write(`${formatReceiptDate(sale.createdAt)} · Hora de Nicaragua`, margin, y + 2, content, 9, ROCHA_BRAND.muted);
  y = write(`Cliente: ${sale.customerName?.trim() || 'Cliente no registrado'}`, margin, y + 14, content, 10, ROCHA_BRAND.ink, true);
  if (sale.customerPhone) y = write(`Teléfono: ${sale.customerPhone}`, margin, y + 2, content, 10, ROCHA_BRAND.muted);
  if (sale.customerAddress) y = write(`Dirección de entrega: ${sale.customerAddress}`, margin, y + 2, content, 10, ROCHA_BRAND.muted);
  y = write(`Venta: ${SALE_STATUS_LABELS[sale.status]}     |     Pago: ${PAYMENT_STATUS_LABELS[sale.paymentStatus]}`, margin, y + 14, content, 10, ROCHA_BRAND.primary, true);
  if (sale.status === 'cancelled') y = write('Venta anulada. El estado de pago corresponde a sus registros.', margin, y + 2, content, 9, ROCHA_BRAND.muted);

  autoTable(pdf, {
    startY: y + 15,
    margin: { top: 48, right: margin, bottom: 70, left: margin },
    head: [['Producto / variante', 'Cant.', 'Precio unit.', 'Importe']],
    body: sale.lines.map((item, index) => [item.description + (item.variantLabel ? `\n${item.variantLabel}` : ''), String(item.quantity), totals.format(item.unitPriceMinor), totals.format(totals.lineTotals[index])]),
    theme: 'plain',
    styles: { font: 'helvetica', fontSize: 10, cellPadding: 10, textColor: ROCHA_BRAND.ink, lineColor: '#e5d3d5', lineWidth: { bottom: 0.5 }, overflow: 'linebreak' },
    headStyles: { fillColor: ROCHA_BRAND.primary, textColor: '#ffffff', fontStyle: 'bold', fontSize: 9 },
    alternateRowStyles: { fillColor: ROCHA_BRAND.paper },
    columnStyles: { 0: { cellWidth: content * 0.49 }, 1: { cellWidth: content * 0.09, halign: 'right' }, 2: { cellWidth: content * 0.21, halign: 'right' }, 3: { cellWidth: content * 0.21, halign: 'right', fontStyle: 'bold' } },
    rowPageBreak: 'avoid',
    didDrawPage: ({ pageNumber }) => {
      if (pageNumber > 1) { write(business.name, margin, 28, content * 0.5, 9, ROCHA_BRAND.primary, true); write('Detalle de la venta · continuación', width / 2, 28, content / 2, 9, ROCHA_BRAND.muted); }
    },
  });
  y = (pdf as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  const showPayments = sale.paidMinor !== undefined && sale.balanceMinor !== undefined;
  const summaryHeight = showPayments ? 112 : 52;
  if (y + summaryHeight + 38 > height - 70) { pdf.addPage(); y = 48; }
  pdf.setFillColor(ROCHA_BRAND.primary); pdf.roundedRect(margin, y, content, 52, 5, 5, 'F');
  write(`TOTAL · ${sale.currency}`, margin + 16, y + 31, 170, 12, '#ffffff', true);
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(20); pdf.setTextColor('#ffffff'); pdf.text(totals.format(totals.totalMinor), width - margin - 16, y + 33, { align: 'right' });
  if (showPayments) {
    write('Recibido', margin + 16, y + 77, content / 2, 11, ROCHA_BRAND.muted);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(12); pdf.setTextColor(ROCHA_BRAND.ink);
    pdf.text(totals.format(sale.paidMinor!), width - margin - 16, y + 77, { align: 'right' });
    line(y + 88);
    write('Saldo pendiente', margin + 16, y + 109, content / 2, 11, ROCHA_BRAND.primary, true);
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13); pdf.setTextColor(ROCHA_BRAND.primary);
    pdf.text(totals.format(sale.balanceMinor!), width - margin - 16, y + 109, { align: 'right' });
  }
  write(`Gracias por elegir ${business.name}.`, margin, y + summaryHeight + 25, content, 10, ROCHA_BRAND.muted);
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page); line(height - 49);
    write('Comprobante comercial · No es una factura fiscal.', margin, height - 31, content - 80, 8, ROCHA_BRAND.muted, false, false);
    pdf.setFontSize(8); pdf.setTextColor(ROCHA_BRAND.muted); pdf.text(`${page} / ${pages}`, width - margin, height - 31, { align: 'right' });
  }
  return pdf.output('arraybuffer');
}
