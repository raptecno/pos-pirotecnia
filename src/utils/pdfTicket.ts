import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Sale } from '../types';
import { formatCurrency, formatDateTime, getPaymentMethodLabel } from './formatters';

export function generateSaleTicketPdf(sale: Sale): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a5',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(251, 191, 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('PIROPOS PIROTECNIA', 12, 12);

  doc.setTextColor(226, 232, 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('COMPROBANTE NO FISCAL — DOCUMENTO DE CONTROL INTERNO', 12, 18);
  doc.text('Venta minorista y mayorista de fuegos artificiales autorizados', 12, 23);

  // Ticket metadata
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Ticket N°: ${sale.ticketNumber}`, 12, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Fecha y hora: ${formatDateTime(sale.createdAt)}`, 12, 41);
  doc.text(`Atendido por: ${sale.cashierName}`, 12, 46);
  if (sale.customerName) {
    doc.text(`Cliente: ${sale.customerName}`, pageWidth - 12, 36, { align: 'right' });
  }
  if (sale.customerPhone) {
    doc.text(`Tel: ${sale.customerPhone}`, pageWidth - 12, 41, { align: 'right' });
  }
  if (sale.status === 'voided') {
    doc.setTextColor(220, 38, 38);
    doc.setFont('helvetica', 'bold');
    doc.text('*** COMPROBANTE ANULADO ***', pageWidth - 12, 46, { align: 'right' });
    doc.setTextColor(15, 23, 42);
  }

  // Items table
  const tableRows = sale.items.map((item) => {
    const modeText =
      item.saleMode === 'combo'
        ? 'Combo'
        : item.saleMode === 'box'
          ? `Caja (${item.unitsPerBox}u)`
          : 'Unidad';

    return [
      item.code,
      item.name,
      modeText,
      String(item.quantity),
      formatCurrency(item.unitPrice),
      formatCurrency(item.subtotal),
    ];
  });

  autoTable(doc, {
    startY: 52,
    margin: { left: 10, right: 10 },
    head: [['Cód.', 'Producto / Combo', 'Modalidad', 'Cant.', 'P. Unit.', 'Subtotal']],
    body: tableRows,
    theme: 'striped',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [248, 250, 252],
      fontSize: 8,
      fontStyle: 'bold',
    },
    bodyStyles: {
      fontSize: 8,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 18 },
      2: { cellWidth: 22 },
      3: { cellWidth: 12, halign: 'center' },
      4: { cellWidth: 22, halign: 'right' },
      5: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 110;
  let y = finalY + 8;

  // Totals box
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Subtotal:', pageWidth - 46, y);
  doc.text(formatCurrency(sale.subtotal), pageWidth - 12, y, { align: 'right' });

  if (sale.discountAmount > 0) {
    y += 5;
    doc.setTextColor(22, 163, 74);
    doc.text('Descuento:', pageWidth - 46, y);
    doc.text(`- ${formatCurrency(sale.discountAmount)}`, pageWidth - 12, y, { align: 'right' });
    doc.setTextColor(15, 23, 42);
  }

  if (sale.surchargeAmount > 0) {
    y += 5;
    doc.setTextColor(217, 119, 6);
    doc.text('Recargo:', pageWidth - 46, y);
    doc.text(`+ ${formatCurrency(sale.surchargeAmount)}`, pageWidth - 12, y, { align: 'right' });
    doc.setTextColor(15, 23, 42);
  }

  y += 7;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(pageWidth - 65, y - 5, 55, 10, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('TOTAL:', pageWidth - 61, y + 1.5);
  doc.text(formatCurrency(sale.total), pageWidth - 13, y + 1.5, { align: 'right' });

  // Payment breakdown on left side
  let payY = finalY + 8;
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Medios de pago:', 12, payY);
  doc.setFont('helvetica', 'normal');
  sale.payments.forEach((p) => {
    payY += 5;
    doc.text(`• ${getPaymentMethodLabel(p.method)}: ${formatCurrency(p.amount)}`, 14, payY);
  });

  if (sale.authorizedByName) {
    payY += 6;
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Ajuste autorizado por: ${sale.authorizedByName}`, 12, payY);
    doc.setTextColor(15, 23, 42);
  }

  // Footer safety notice
  const footerY = Math.max(y, payY) + 14;
  doc.setDrawColor(203, 213, 225);
  doc.line(12, footerY, pageWidth - 12, footerY);
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'SEGURIDAD: Conservar en lugar fresco y seco. Manipular solo adultos siguiendo instrucciones.',
    pageWidth / 2,
    footerY + 5,
    { align: 'center' }
  );
  doc.text(
    '¡Gracias por su compra! — PiroPOS',
    pageWidth / 2,
    footerY + 10,
    { align: 'center' }
  );

  doc.save(`Ticket_${sale.ticketNumber}.pdf`);
}

export function buildWhatsAppShareUrl(sale: Sale, phoneOverride?: string): string {
  const lines: string[] = [
    `*PIROPOS PIROTECNIA* - Comprobante No Fiscal`,
    `Ticket: *${sale.ticketNumber}*`,
    `Fecha: ${formatDateTime(sale.createdAt)}`,
    sale.customerName ? `Cliente: ${sale.customerName}` : '',
    ``,
    `*Detalle de compra:*`,
    ...sale.items.map((item) => {
      const mode =
        item.saleMode === 'combo'
          ? 'Combo'
          : item.saleMode === 'box'
            ? `Caja x${item.unitsPerBox}u`
            : 'u.';
      return `- ${item.quantity}x ${item.name} (${mode}): ${formatCurrency(item.subtotal)}`;
    }),
    ``,
    `Subtotal: ${formatCurrency(sale.subtotal)}`,
    sale.discountAmount > 0 ? `Descuento: -${formatCurrency(sale.discountAmount)}` : '',
    sale.surchargeAmount > 0 ? `Recargo: +${formatCurrency(sale.surchargeAmount)}` : '',
    `*TOTAL: ${formatCurrency(sale.total)}*`,
    ``,
    `Pagos: ${sale.payments.map((p) => `${getPaymentMethodLabel(p.method)} (${formatCurrency(p.amount)})`).join(' + ')}`,
    ``,
    `¡Gracias por elegirnos! Recordá usar la pirotecnia con responsabilidad.`,
  ].filter(Boolean);

  const encoded = encodeURIComponent(lines.join('\n'));
  const rawPhone = (phoneOverride ?? sale.customerPhone ?? '').replace(/[^\d]/g, '');
  if (rawPhone.length >= 8) {
    return `https://wa.me/${rawPhone}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}
