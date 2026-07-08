import PDFDocument from 'pdfkit';
import type { Sale, SaleLine, SalePayment, Store, User } from '@prisma/client';

type SaleWithDetails = Sale & {
  store: Store;
  cashier: Pick<User, 'fullName'>;
  lines: SaleLine[];
  payments: SalePayment[];
};

import { getSettings } from './settings.service.js';

export function buildReceiptPdf(sale: SaleWithDetails): Promise<Buffer> {
  const { currencySymbol } = getSettings();

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: [226, 600], margin: 12 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(14).font('Helvetica-Bold').text(sale.store.name, { align: 'center' });
    if (sale.store.address) {
      doc.fontSize(8).font('Helvetica').text(sale.store.address, { align: 'center' });
    }
    doc.moveDown(0.5);
    doc.fontSize(9).text(`Receipt: ${sale.receiptNumber}`);
    doc.text(`Date: ${sale.createdAt.toLocaleString()}`);
    doc.text(`Cashier: ${sale.cashier.fullName}`);
    doc.moveDown(0.5);

    doc.font('Helvetica-Bold').text('Items');
    doc.font('Helvetica');
    doc.moveDown(0.3);

    for (const line of sale.lines) {
      doc.fontSize(8).text(`${line.productName} (${line.variantLabel})`);
      doc.text(
        `  ${line.quantity} x ${currencySymbol}${Number(line.unitPrice).toFixed(2)} = ${currencySymbol}${Number(line.lineTotal).toFixed(2)}`
      );
    }

    doc.moveDown(0.5);
    doc.fontSize(9);
    doc.text(`Subtotal: ${currencySymbol}${Number(sale.subtotal).toFixed(2)}`);
    if (Number(sale.discountAmount) > 0) {
      doc.text(`Discount: -${currencySymbol}${Number(sale.discountAmount).toFixed(2)}`);
    }
    doc.text(`Tax: ${currencySymbol}${Number(sale.taxAmount).toFixed(2)}`);
    doc.font('Helvetica-Bold').text(`TOTAL: ${currencySymbol}${Number(sale.totalAmount).toFixed(2)}`);

    doc.moveDown(0.5);
    doc.font('Helvetica').fontSize(8).text('Payment:');
    for (const p of sale.payments) {
      doc.text(`  ${p.method.replace('_', ' ')}: ${currencySymbol}${Number(p.amount).toFixed(2)}`);
    }

    doc.moveDown(1);
    doc.fontSize(8).text('Thank you for your purchase!', { align: 'center' });

    doc.end();
  });
}
